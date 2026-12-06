import { Request, Response } from 'express'
import { readPagination } from '../libs/config'
import { OrderStatus } from '../libs/enums/order.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { T } from '../libs/types/common'
import { ExtendedRequest } from '../libs/types/member'
import OrderService from '../models/Order.service'

const orderController: T = {}
const orderService = new OrderService()

const statusLabels: Record<OrderStatus, string> = {
	[OrderStatus.PAUSE]: 'Pending',
	[OrderStatus.PROCESS]: 'Processing',
	[OrderStatus.FINISH]: 'Completed',
	[OrderStatus.DELETE]: 'Canceled',
}

function readOrderInquiry(query: Request['query']) {
	const { page, limit } = query
	const orderStatus = query.orderStatus === '' ? undefined : query.orderStatus
	if (orderStatus !== undefined && !Object.values(OrderStatus).includes(orderStatus as OrderStatus)) {
		throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
	}
	return { ...readPagination(page, limit), orderStatus: orderStatus as OrderStatus | undefined }
}

function ordersUrl(inquiry: ReturnType<typeof readOrderInquiry>) {
	const params = new URLSearchParams({ page: String(inquiry.page), limit: String(inquiry.limit) })
	if (inquiry.orderStatus) params.set('orderStatus', inquiry.orderStatus)
	return `/admin/order/all?${params}`
}

async function renderAdminOrders(res: Response, inquiry: ReturnType<typeof readOrderInquiry>, errorMessage?: string) {
	const result = await orderService.getAdminOrders(inquiry)
	res.render('orders', {
		...result, inquiry, statusLabels, errorMessage,
		pageUrl: (page: number) => ordersUrl({ ...inquiry, page }),
	})
}

orderController.createOrder = async (req: ExtendedRequest, res: Response) => {
	const result = await orderService.createOrder(req.member, req.body)
	res.status(HttpCode.CREATED).json(result)
}

orderController.getMyOrders = async (req: ExtendedRequest, res: Response) => {
	res.json(await orderService.getMyOrders(req.member, readOrderInquiry(req.query)))
}

orderController.updateOrder = async (req: ExtendedRequest, res: Response) => {
	const result = await orderService.updateOrder(req.member, req.body)
	res.json(result)
}

orderController.getAdminOrders = async (req: Request, res: Response) => {
	const inquiry = readOrderInquiry(req.query)
	if (req.accepts(['html', 'json']) === 'json') {
		res.json(await orderService.getAdminOrders(inquiry))
	} else await renderAdminOrders(res, inquiry)
}

orderController.updateAdminOrder = async (req: Request<{ id: string }>, res: Response) => {
	const wantsJson = req.accepts(['html', 'json']) === 'json'
	const inquiry = wantsJson ? undefined : readOrderInquiry(req.query)
	try {
		const order = await orderService.updateAdminOrder(req.params.id, req.body?.orderStatus)
		if (inquiry) res.redirect(303, ordersUrl(inquiry))
		else res.json(order)
	} catch (err) {
		if (!inquiry || !(err instanceof Errors)) throw err
		await renderAdminOrders(res.status(err.code), inquiry, err.message)
	}
}

export default orderController

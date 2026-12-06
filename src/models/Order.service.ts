import { PipelineStage, Types } from 'mongoose'
import { toObjectId } from '../libs/config'
import { OrderStatus } from '../libs/enums/order.enum'
import { ProductStatus } from '../libs/enums/product.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { Member } from '../libs/types/member'
import {
	AdminOrder,
	Order,
	OrderInquiry,
	OrderItemInput,
	OrderUpdateInput,
} from '../libs/types/order'
import MemberModel from '../schema/Member.model'
import OrderModel from '../schema/Order.model'
import OrderItemModel from '../schema/OrderItem.model'
import ProductModel from '../schema/Product.model'
import MemberService from './Member.service'

const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
	[OrderStatus.PAUSE]: [OrderStatus.PROCESS, OrderStatus.DELETE],
	[OrderStatus.PROCESS]: [OrderStatus.FINISH],
	[OrderStatus.FINISH]: [],
	[OrderStatus.DELETE]: [],
}

const orderDetails: PipelineStage[] = [
	{
		$lookup: {
			from: OrderItemModel.collection.name,
			localField: '_id',
			foreignField: 'orderId',
			as: 'orderItems',
		},
	},
	{
		$lookup: {
			from: ProductModel.collection.name,
			localField: 'orderItems.productId',
			foreignField: '_id',
			as: 'productData',
		},
	},
]

class OrderService {
	private readonly memberService = new MemberService()

	public async createOrder(
		member: Member,
		input: OrderItemInput[],
	): Promise<Order> {
		if (!Array.isArray(input) || !input.length || input.length > 100) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}

		const quantities = new Map<
			string,
			{ productId: Types.ObjectId; itemQuantity: number }
		>()
		for (const item of input) {
			const productId = toObjectId(item?.productId)
			const key = productId.toHexString()
			if (!Number.isSafeInteger(item.itemQuantity) || item.itemQuantity < 1) {
				throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
			}
			const itemQuantity =
				(quantities.get(key)?.itemQuantity ?? 0) + item.itemQuantity
			if (!Number.isSafeInteger(itemQuantity))
				throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
			quantities.set(key, { productId, itemQuantity })
		}

		return OrderModel.db.transaction(async session => {
			const items = [...quantities.values()]
			const products = await ProductModel.find({
				_id: { $in: items.map(item => item.productId) },
				productStatus: ProductStatus.PROCESS,
			})
				.select('productPrice productLeftCount')
				.session(session)
				.lean()
				.exec()
			const catalog = new Map(
				products.map(product => [product._id.toHexString(), product]),
			)
			let amount = 0
			const orderItems = items.map(item => {
				const product = catalog.get(item.productId.toHexString())
				if (!product || product.productLeftCount < item.itemQuantity) {
					throw new Errors(HttpCode.CONFLICT, Message.PRODUCT_UNAVAILABLE)
				}
				const cents = Math.round(product.productPrice * 100)
				if (cents < 0 || !Number.isSafeInteger(cents)) {
					throw new Errors(HttpCode.CONFLICT, Message.PRODUCT_UNAVAILABLE)
				}
				amount += cents * item.itemQuantity
				return { ...item, itemPrice: cents / 100 }
			})
			const delivery = amount < 10000 ? 500 : 0
			if (!Number.isSafeInteger(amount + delivery))
				throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)

			const order = new OrderModel({
				orderTotal: (amount + delivery) / 100,
				orderDelivery: delivery / 100,
				memberId: member._id,
			})
			await order.save({ session })
			await OrderItemModel.insertMany(
				orderItems.map(item => ({ ...item, orderId: order._id })),
				{ session },
			)
			return order.toObject()
		})
	}

	public getMyOrders(member: Member, inquiry: OrderInquiry): Promise<Order[]> {
		return OrderModel.aggregate<Order>([
			{
				$match: {
					memberId: member._id,
					...(inquiry.orderStatus ? { orderStatus: inquiry.orderStatus } : {}),
				},
			},
			{ $sort: { updatedAt: -1, _id: -1 } },
			{ $skip: (inquiry.page - 1) * inquiry.limit },
			{ $limit: inquiry.limit },
			...orderDetails,
		]).exec()
	}

	public async getAdminOrders({ page, limit, orderStatus }: OrderInquiry) {
		const orders = await OrderModel.aggregate<AdminOrder>([
			{ $match: orderStatus ? { orderStatus } : {} },
			{ $sort: { createdAt: -1, _id: -1 } },
			{ $skip: (page - 1) * limit },
			{ $limit: limit + 1 },
			...orderDetails,
			{
				$lookup: {
					from: MemberModel.collection.name,
					localField: 'memberId',
					foreignField: '_id',
					pipeline: [{ $project: { _id: 0, memberNick: 1 } }],
					as: 'customer',
				},
			},
			{ $set: { customer: { $arrayElemAt: ['$customer', 0] } } },
		]).exec()

		return {
			orders: orders.slice(0, limit).map(order => ({
				...order,
				availableStatuses: nextStatuses[order.orderStatus] ?? [],
			})),
			hasNext: orders.length > limit,
		}
	}

	public updateOrder(
		member: Member,
		input: OrderUpdateInput,
	): Promise<Order> {
		return this.changeOrderStatus(input?.orderId, input?.orderStatus, member._id)
	}

	public updateAdminOrder(id: string, status: unknown): Promise<Order> {
		return this.changeOrderStatus(id, status)
	}

	private async changeOrderStatus(id: unknown, status: unknown, memberId?: Types.ObjectId): Promise<Order> {
		const orderId = toObjectId(id)
		const orderStatus = status as OrderStatus
		if (!Object.values(OrderStatus).includes(orderStatus)) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}

		return OrderModel.db.transaction(async session => {
			const order = await OrderModel.findOne({
				_id: orderId,
				...(memberId ? { memberId } : {}),
			})
				.session(session)
				.exec()
			if (!order) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
			if (order.orderStatus === orderStatus) return order.toObject()
			if (!nextStatuses[order.orderStatus]?.includes(orderStatus)) {
				throw new Errors(HttpCode.CONFLICT, Message.INVALID_ORDER_STATUS)
			}

			order.orderStatus = orderStatus
			await order.save({ session })
			if (orderStatus === OrderStatus.PROCESS)
				await this.memberService.addUserPoint(order.memberId, session)
			return order.toObject()
		})
	}
}

export default OrderService

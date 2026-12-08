import { NextFunction, Request, Response } from 'express'
import { Error as MongooseError } from 'mongoose'
import { unlink } from 'node:fs/promises'
import { ProductCollection } from '../libs/enums/product.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { T } from '../libs/types/common'
import { AdminRequest, Member } from '../libs/types/member'
import { ProductInput, ProductUpdateInput } from '../libs/types/product'
import ProductService from '../models/Product.service'

const productController: T = {}
const productService = new ProductService()

const typeLabels: Record<ProductCollection, string> = {
	DISH: 'Bouquet',
	SALAD: 'Flower box',
	DESERT: 'Potted plant',
	DRINK: 'Vase',
	OTHER: 'Other',
}

const editableFields = [
	'productName', 'productPrice', 'productLeftCount', 'productCollection',
	'productSize', 'productVolume', 'productWeight', 'productHeight',
	'productDiameter', 'productDesc',
] as const

productController.getProducts = async (req: Request, res: Response) => {
	res.json(await productService.getProducts(req.query))
}

productController.getSignatureProducts = async (_req: Request, res: Response) => {
	res.json(await productService.getSignatureProducts())
}

function readSignatureFields(body: Request['body']): Pick<ProductInput, 'isSignature' | 'signatureOrder'> {
	const isSignature = body?.isSignature === 'true'
	const value: unknown = body?.signatureOrder
	if (!isSignature || value === undefined || value === '') return { isSignature, signatureOrder: null }
	const signatureOrder = typeof value === 'string' ? Number(value) : NaN
	if (!Number.isSafeInteger(signatureOrder) || signatureOrder < 1)
		throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
	return { isSignature, signatureOrder }
}

productController.getProduct = async (
	req: Request<{ id: string }> & { member?: Member },
	res: Response,
) => {
	res.json(await productService.getProduct(req.params.id, req.member?._id))
}

productController.getAllProducts = async (req: Request, res: Response) => {
	try {
		console.log('getAllProducts')
		const data = await productService.getAllProducts()
		res.render('products', { products: data, typeLabels })
	} catch (err) {
		console.log('ERROR, getAllProducts:', err)
		if (err instanceof Errors) res.status(err.code).json(err)
		else res.status(Errors.standard.code).json(Errors.standard)
	}
}

productController.createNewProduct = async (
	req: AdminRequest,
	res: Response,
) => {
	try {
		console.log('createNewProduct')
		if (!req.files?.length)
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)

		const data: ProductInput = { ...req.body, ...readSignatureFields(req.body) }
		data.productImages = req.files.map(ele => {
			return ele.path.replace(/\\/g, '/')
		})

		await productService.createNewProduct(data)
		res.redirect(303, '/admin/product/all')
	} catch (err) {
		console.log('ERROR, createNewProduct:', err)
		const errorMessage =
			err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG
		const products = await productService.getAllProducts()
		res.status(err instanceof Errors ? err.code : HttpCode.INTERNAL_SERVER_ERROR)
			.render('products', { products, errorMessage, typeLabels })
	}
}

productController.updateChosenProduct = async (
	req: Request<{ id: string }>,
	res: Response,
) => {
	try {
		console.log('updateChosenProduct')
		const id = req.params.id

		const result = await productService.updateChosenProduct(id, req.body)

		res.status(HttpCode.OK).json({ data: result })
	} catch (err) {
		console.log('ERROR, updateChosenProduct:', err)
		if (err instanceof Errors) res.status(err.code).json(err)
		else res.status(Errors.standard.code).json(Errors.standard)
	}
}

productController.loadProductForEdit = async (
	req: Request<{ id: string }>,
	res: Response,
	next: NextFunction,
) => {
	res.locals.typeLabels = typeLabels
	try {
		res.locals.product = await productService.getAdminProduct(req.params.id)
		next()
	} catch (error) {
		if (!(error instanceof Errors)) throw error
		res.status(error.code).render('product-edit', { product: null, errorMessage: error.message })
	}
}

productController.getProductEdit = (_req: Request, res: Response) => {
	res.render('product-edit')
}

productController.saveProductEdit = async (req: Request<{ id: string }>, res: Response) => {
	const { id } = req.params
	const revision: unknown = req.body?.revision
	const files = Array.isArray(req.files) ? req.files : []
	const draft = Object.fromEntries(
		editableFields.flatMap(field => {
			const value: unknown = req.body?.[field]
			return typeof value === 'string' ? [[field, value]] : []
		}),
	)

	try {
		const expectedRevision = typeof revision === 'string' && revision ? new Date(revision) : null
		if (
			typeof revision !== 'string' ||
			(expectedRevision && !Number.isFinite(expectedRevision.getTime())) ||
			!draft.productName?.trim() ||
			!draft.productPrice?.trim() ||
			!draft.productLeftCount?.trim() ||
			!draft.productCollection
		) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}

		const input: ProductUpdateInput = {
			...draft,
			productName: draft.productName.trim(),
			...readSignatureFields(req.body),
		}
		if (files.length) input.productImages = files.map(file => file.path.replace(/\\/g, '/'))

		await productService.updateChosenProduct(id, input, expectedRevision)
		res.redirect(303, `/admin/product/all#product-${id}`)
	} catch (error) {
		let status = HttpCode.INTERNAL_SERVER_ERROR
		let message: string = Message.UPDATE_FAILED
		let changed = false
		if (error instanceof Errors) {
			status = error.code
			message = error.message
			changed = error.message === Message.PRODUCT_EDIT_CONFLICT
		} else if (error instanceof MongooseError.ValidationError || error instanceof MongooseError.CastError) {
			status = HttpCode.BAD_REQUEST
			message = Message.INVALID_INPUT
		} else if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
			status = HttpCode.CONFLICT
			message = 'A product with that name and size or volume already exists.'
		} else {
			console.error('Product edit failed:', error instanceof Error ? error.name : 'Unknown error')
		}
		if (status < 500) await Promise.allSettled(files.map(file => unlink(file.path)))
		res.status(status).render('product-edit', {
			draft: { ...draft, isSignature: req.body?.isSignature === 'true', signatureOrder: req.body?.signatureOrder },
			revision, changed, errorMessage: message,
		})
	}
}

export default productController

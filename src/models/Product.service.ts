import { Types } from 'mongoose'
import { readPagination, toObjectId } from '../libs/config'
import { ProductCollection, ProductStatus, signatureProductCollections } from '../libs/enums/product.enum'
import { ViewGroup } from '../libs/enums/view.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import {
	Product,
	ProductInput,
	ProductUpdateInput,
} from '../libs/types/product'
import { ViewInput } from '../libs/types/view'
import ProductModel from '../schema/Product.model'
import ViewModel from '../schema/View.model'

class ProductService {
	private readonly productModel

	constructor() {
		this.productModel = ProductModel
	}
	/* SPA */
	public getProducts(query: {
		page?: unknown
		limit?: unknown
		productCollection?: unknown
		search?: unknown
	}) {
		const { limit, offset } = readPagination(query.page, query.limit)
		const { productCollection, search } = query
		if (
			productCollection !== undefined &&
			!Object.values(ProductCollection).includes(
				productCollection as ProductCollection,
			)
		) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}
		if (
			search !== undefined &&
			(typeof search !== 'string' || search.length > 100)
		) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}
		const filter = {
			productStatus: ProductStatus.PROCESS,
			...(productCollection !== undefined
				? { productCollection: productCollection as ProductCollection }
				: {}),
			...(search
				? {
						productName: new RegExp(
							(search as string).replace(/[.*+?^\${}()|[\]\\]/g, '\\$&'),
							'i',
						),
					}
				: {}),
		}
		return this.productModel
			.find(filter)
			.sort({ createdAt: -1, _id: -1 })
			.skip(offset)
			.limit(limit)
			.lean()
			.exec()
	}

	public getSignatureProducts() {
		return this.productModel.aggregate<Product>([
			{ $match: {
				productStatus: ProductStatus.PROCESS,
				productCollection: { $in: signatureProductCollections },
				isSignature: true,
			} },
			{ $addFields: { signatureRank: { $ifNull: ['$signatureOrder', Number.MAX_SAFE_INTEGER] } } },
			{ $sort: { signatureRank: 1, createdAt: -1, _id: 1 } },
			{ $limit: 3 },
			{ $project: { signatureRank: 0 } },
		]).exec()
	}

	public async getProduct(id: string, memberId?: Types.ObjectId) {
		const filter = { _id: toObjectId(id), productStatus: ProductStatus.PROCESS }
		const readProduct = async () => {
			const product = await this.productModel.findOne(filter).lean().exec()
			if (!product) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
			return product
		}
		if (!memberId) return readProduct()

		const view: ViewInput = {
			memberId,
			viewRefId: filter._id,
			viewGroup: ViewGroup.PRODUCT,
		}
		try {
			return await this.productModel.db.transaction(async session => {
				const product = await this.productModel
					.findOne(filter)
					.session(session)
					.lean()
					.exec()
				if (!product)
					throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
				const now = new Date()
				const recorded = await ViewModel.updateOne(
					view,
					{ $setOnInsert: { ...view, createdAt: now, updatedAt: now } },
					{
						upsert: true,
						session,
						timestamps: false,
					},
				)
				if (recorded.upsertedCount) {
					await this.productModel.updateOne(
						filter,
						{ $inc: { productViews: 1 } },
						{ session, timestamps: false },
					)
					product.productViews = (product.productViews ?? 0) + 1
				}
				return product
			})
		} catch (err) {
			// A concurrent request may have recorded the same member's view.
			if (err && typeof err === 'object' && 'code' in err && err.code === 11000)
				return readProduct()
			throw err
		}
	}

	/* SSR */
	public async getAllProducts(): Promise<Product[]> {
		const result = await this.productModel.find().exec()
		if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)

		return result as Product[]
	}

	public async getAdminProduct(id: string) {
		const product = await this.productModel.findById(toObjectId(id)).lean().exec()
		if (!product) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
		return product
	}

	public async createNewProduct(input: ProductInput): Promise<Product> {
		if (input.isSignature && !signatureProductCollections.includes(input.productCollection))
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_SIGNATURE_CATEGORY)
		try {
			return (await this.productModel.create(input)) as Product
		} catch (err) {
			console.error('Error, model: createNewProduct', err)
			throw new Errors(HttpCode.BAD_REQUEST, Message.CREATE_FAILED)
		}
	}

	public async updateChosenProduct(
		id: string,
		input: ProductUpdateInput,
		expectedRevision?: Date | null,
	): Promise<Product> {
		if (input.isSignature !== undefined && typeof input.isSignature !== 'boolean')
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)

		const category = input.productCollection
		const leavingSignatureCategories = category !== undefined && !signatureProductCollections.includes(category)
		if (input.isSignature && leavingSignatureCategories)
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_SIGNATURE_CATEGORY)

		const filter = {
			_id: toObjectId(id),
			...(expectedRevision === undefined ? {} : { updatedAt: expectedRevision }),
			...(input.isSignature && category === undefined
				? { productCollection: { $in: signatureProductCollections } }
				: {}),
		}
		const fields = [
			'productStatus',
			'productCollection',
			'productName',
			'productPrice',
			'productLeftCount',
			'productSize',
			'productVolume',
			'productWeight',
			'productHeight',
			'productDiameter',
			'isSignature',
			'signatureOrder',
			'productDesc',
			'productImages',
			'productViews',
		] as const
		const updates = Object.fromEntries(
			fields
				.filter(field => input?.[field] !== undefined)
				.map(field => [field, input[field]]),
		)
		if (leavingSignatureCategories || input.isSignature === false) {
			updates.isSignature = false
			updates.signatureOrder = null
		}
		if (!Object.keys(updates).length) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}
		const result = await this.productModel
			.findOneAndUpdate(
				filter,
				{ $set: updates },
				{
					returnDocument: 'after',
					runValidators: true,
				},
			)
			.exec()
		if (!result) {
			if (expectedRevision !== undefined)
				throw new Errors(HttpCode.CONFLICT, Message.PRODUCT_EDIT_CONFLICT)
			throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
		}
		return result as Product
	}
}

export default ProductService

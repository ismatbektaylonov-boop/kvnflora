import mongoose, { Schema } from 'mongoose'
import {
	ProductCollection,
	ProductSize,
	ProductStatus,
	ProductVolume,
} from '../libs/enums/product.enum'

const measurement = {
	type: Number,
	validate: {
		// Empty optional form inputs are cast to null by Mongoose.
		validator: (value: number | null) => value === null || (Number.isFinite(value) && value > 0),
		message: 'Product measurements must be positive numbers.',
	},
}

const productSchema = new Schema(
	{
		productStatus: {
			type: String,
			enum: ProductStatus,
			default: ProductStatus.PAUSE,
		},

		productCollection: {
			type: String,
			enum: ProductCollection,
			required: true,
		},

		productName: {
			type: String,
			required: true,
		},

		productPrice: {
			type: Number,
			required: true,
			min: 0,
		},

		productLeftCount: {
			type: Number,
			required: true,
			min: 0,
			validate: Number.isSafeInteger,
		},

		productSize: {
			type: String,
			enum: ProductSize,
			default: ProductSize.NORMAL,
		},

		productVolume: {
			type: Number,
			enum: ProductVolume,
			default: ProductVolume.ONE,
		},

		productWeight: measurement,
		productHeight: measurement,
		productDiameter: measurement,

		isSignature: {
			type: Boolean,
			default: false,
		},

		signatureOrder: {
			type: Number,
			min: 1,
			validate: (value: number | null) => value === null || Number.isSafeInteger(value),
		},

		productDesc: {
			type: String,
		},

		productImages: {
			type: [String],
			default: [],
		},

		productViews: {
			type: Number,
			default: 0,
		},
	},
	{ timestamps: true },
) // updatedAt va createdAt

productSchema.index(
	{ productName: 1, productSize: 1, productVolume: 1 },
	{ unique: true },
)

export default mongoose.model('Product', productSchema)

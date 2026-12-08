import { Types } from 'mongoose'
import {
	ProductCollection,
	ProductSize,
	ProductStatus,
} from '../enums/product.enum'

interface ProductOptions {
	isSignature?: boolean
	signatureOrder?: number | null
	productWeight?: number | null // Kilograms
	productHeight?: number | null // Centimeters
	productDiameter?: number | null // Centimeters
}

export interface Product extends ProductOptions {
	_id: Types.ObjectId
	productStatus: ProductStatus
	productCollection: ProductCollection
	productName: string
	productPrice: number
	productLeftCount: number
	productSize: ProductSize
	productVolume: number
	productDesc?: string
	productImages: string[]
	productViews: number
}

export interface ProductInput extends ProductOptions {
	productStatus?: ProductStatus
	productCollection: ProductCollection
	productName: string
	productPrice: number
	productLeftCount: number
	productSize?: ProductSize
	productVolume?: number
	productDesc?: string
	productImages?: string[]
	productViews?: number
}

export interface ProductUpdateInput extends ProductOptions {
	productStatus?: ProductStatus
	productCollection?: ProductCollection
	productName?: string
	productPrice?: number
	productLeftCount?: number
	productSize?: ProductSize
	productVolume?: number
	productDesc?: string
	productImages?: string[]
	productViews?: number
}

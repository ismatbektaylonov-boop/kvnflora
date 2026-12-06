import { Types } from 'mongoose'
import { OrderStatus } from '../enums/order.enum'
import { Product } from './product'

export interface OrderItemInput {
	itemQuantity: number
	itemPrice?: number
	productId: string | Types.ObjectId
}

export interface Order {
	_id: Types.ObjectId
	memberId: Types.ObjectId
	orderTotal: number
	orderDelivery: number
	orderStatus: OrderStatus
	createdAt: Date
	updatedAt: Date
	orderItems?: OrderItem[]
	productData?: Product[]
}

export interface OrderItem {
	_id: Types.ObjectId
	itemQuantity: number
	itemPrice: number
	orderId: Types.ObjectId
	productId: Types.ObjectId
	createdAt: Date
	updatedAt: Date
}

export interface AdminOrder extends Order {
	customer?: { memberNick: string }
}

export interface OrderInquiry {
	page: number
	limit: number
	orderStatus?: OrderStatus
}

export interface OrderUpdateInput {
	orderId: string
	orderStatus: OrderStatus
}

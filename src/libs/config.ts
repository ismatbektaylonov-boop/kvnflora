import { Types } from 'mongoose'
import Errors, { HttpCode, Message } from './Errors'

export const MORGAN_FORMAT = `:method :url :response-time [:status] \n`

export function toObjectId(value: unknown): Types.ObjectId {
	if (value instanceof Types.ObjectId) return value
	if (typeof value === 'string' && /^[a-f\d]{24}$/i.test(value)) {
		return new Types.ObjectId(value)
	}
	throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
}

export function readPagination(page: unknown = 1, limit: unknown = 20) {
	const isPositiveInteger = (value: unknown) =>
		(typeof value === 'number' ||
			(typeof value === 'string' && /^\d+$/.test(value))) &&
		Number.isSafeInteger(Number(value)) &&
		Number(value) > 0
	if (
		!isPositiveInteger(page) ||
		!isPositiveInteger(limit) ||
		Number(limit) > 100
	) {
		throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
	}
	const offset = (Number(page) - 1) * Number(limit)
	if (!Number.isSafeInteger(offset))
		throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
	return { page: Number(page), limit: Number(limit), offset }
}

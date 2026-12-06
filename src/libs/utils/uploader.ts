import multer from 'multer'
import path from 'node:path'
import { v4 } from 'uuid'
import Errors, { HttpCode, Message } from '../Errors'

const imageExtensions = new Map([
	['image/jpeg', '.jpg'],
	['image/png', '.png'],
	['image/webp', '.webp'],
])

const makeUploader = (address: 'members' | 'products') => multer({
	storage: multer.diskStorage({
		destination: path.join('uploads', address),
		filename: (_req, file, callback) => {
			callback(null, v4() + imageExtensions.get(file.mimetype))
		},
	}),
	limits: { fileSize: 5 * 1024 * 1024 },
	fileFilter: (_req, file, callback) => {
		if (!imageExtensions.has(file.mimetype)) {
			callback(new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT))
			return
		}
		callback(null, true)
	},
})

export default makeUploader

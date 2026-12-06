import { Request, Response } from 'express'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { T } from '../libs/types/common'
import { AdminRequest, Member } from '../libs/types/member'
import { ProductInput } from '../libs/types/product'
import ProductService from '../models/Product.service'

const productController: T = {}
const productService = new ProductService()

productController.getProducts = async (req: Request, res: Response) => {
	res.json(await productService.getProducts(req.query))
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
		res.render('products', { products: data })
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

		const data: ProductInput = req.body
		data.productImages = req.files.map(ele => {
			return ele.path.replace(/\\/g, '/')
		})

		await productService.createNewProduct(data)
		res.redirect(303, '/admin/product/all')
	} catch (err) {
		console.log('ERROR, createNewProduct:', err)
		const message =
			err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG
		res.status(err instanceof Errors ? err.code : HttpCode.INTERNAL_SERVER_ERROR).send(
			`<script>alert(${JSON.stringify(message)}); window.location.replace('/admin/product/all')</script>`,
		)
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

export default productController

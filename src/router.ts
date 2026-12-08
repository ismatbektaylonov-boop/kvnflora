import express from 'express'
import memberController from './controllers/member.controller'
import orderController from './controllers/order.controller'
import productController from './controllers/product.controller'
import makeUploader from './libs/utils/uploader'
const router = express.Router()

/** Member */
router.get('/member/restaurant', memberController.getRestaurant)
router.post(['/member/login', '/login'], memberController.login)
router.post(['/member/signup', '/signup'], memberController.signup)
router.post('/member/logout', memberController.logout)
router.get(
	'/member/detail',
	memberController.retrieveAuth,
	memberController.verifyAuth,
	memberController.getMemberDetail,
)
router.post(
	'/member/update',
	memberController.retrieveAuth,
	memberController.verifyAuth,
	makeUploader('members').single('memberImage'),
	memberController.updateMember,
)
router.get('/member/top-users', memberController.getTopUsers)

/** Product */
router.get('/product/all', productController.getProducts)
router.get('/product/signature', productController.getSignatureProducts)
router.get(
	'/product/:id',
	memberController.retrieveAuth,
	productController.getProduct,
)

/** Order */
router.post(
	'/order/create',
	memberController.retrieveAuth,
	memberController.verifyAuth,
	orderController.createOrder,
)
router.get(
	'/order/all',
	memberController.retrieveAuth,
	memberController.verifyAuth,
	orderController.getMyOrders,
)
router.post(
	'/order/update',
	memberController.retrieveAuth,
	memberController.verifyAuth,
	orderController.updateOrder,
)

export default router

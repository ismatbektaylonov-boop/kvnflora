import express from 'express'
import admin from './controllers/restaurant.controller'
import orders from './controllers/order.controller'
import products from './controllers/product.controller'
import makeUploader from './libs/utils/uploader'
const router = express.Router()
// Administrator responses are private and negotiate HTML or JSON.
router.use((req, res, next) => {
	res.set('Cache-Control', 'no-store')
	res.vary('Accept')
	next()
})
router.get('/', admin.goHome)
router.get('/login', admin.getLogin).post('/login', admin.processLogin)
// Public setup is available only until the first administrator exists.
router.get('/signup', admin.verifySignupAccess, admin.getSignup)
router.post(
	'/signup',
	admin.verifySignupAccess,
	makeUploader('members').single('memberImage'),
	admin.processSignup,
)
router.post('/logout', admin.logout)
router.get(['/check', '/check-me'], admin.verifyRestaurant, admin.checkAuthSession)
router.get('/product/all', admin.verifyRestaurant, products.getAllProducts)
router.post(
	'/product/create',
	admin.verifyRestaurant,
	makeUploader('products').array('productImages', 5),
	products.createNewProduct,
)
router.post('/product/:id', admin.verifyRestaurant, products.updateChosenProduct)
router.get('/user/all', admin.verifyRestaurant, admin.getUsers)
router.post('/user/edit', admin.verifyRestaurant, admin.updateChosenUser)
router.get('/order/all', admin.verifyRestaurant, orders.getAdminOrders)
router.post('/order/:id/status', admin.verifyRestaurant, orders.updateAdminOrder)
export default router

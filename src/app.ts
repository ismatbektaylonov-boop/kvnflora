import express, { ErrorRequestHandler } from 'express'
import morgan from 'morgan'
import path from 'path'
import { MORGAN_FORMAT } from './libs/config'
import router from './router'
import routerAdmin from './routerAdmin'

import ConnectMongoDB from 'connect-mongodb-session'
import session from 'express-session'
import { MulterError } from 'multer'
import Errors, { HttpCode, Message } from './libs/Errors'

const { MONGO_URL, SESSION_SECRET } = process.env
if (!MONGO_URL || !SESSION_SECRET) {
	throw new Error('Set MONGO_URL and SESSION_SECRET before starting the server')
}

const MongoDBStore = ConnectMongoDB(session)
const store = new MongoDBStore({
	uri: MONGO_URL,
	collection: 'sessions',
})

/** 1–ENTRANCE **/
const app = express()
app.use(express.static(path.join(__dirname, 'public')))
app.use('/uploads', (req, res, next) => {
	if (!/^\/(members|products)\/[\w-]+\.(jpe?g|png|webp)$/i.test(req.path)) {
		res.sendStatus(HttpCode.NOT_FOUND)
		return
	}
	res.setHeader('X-Content-Type-Options', 'nosniff')
	next()
}, express.static(path.resolve('uploads')))
app.use(express.urlencoded({ extended: true }))
app.use(express.json())
app.use(morgan(MORGAN_FORMAT))

/** 2–SESSIONS **/
app.use(
	session({
		secret: SESSION_SECRET,
		cookie: {
			maxAge: 1000 * 3600 * 6, //6hr
			sameSite: 'lax',
		},
		store: store,
		resave: false,
		saveUninitialized: false,
	}),
)

app.use(function (req, res, next) {
	res.locals.member = req.session.member
	next()
})

/** 3–VIEWS **/
app.set('views', path.join(__dirname, 'views'))
app.set('view engine', 'ejs')

/** 4–ROUTERS **/
app.use('/admin', routerAdmin) //EJS
app.use('/', router) //REACT

const handleRequestError: ErrorRequestHandler = (err, req, res, next) => {
	if (res.headersSent) {
		next(err)
		return
	}
	if (err instanceof Errors) {
		res.status(err.code).json({ code: err.code, message: err.message })
		return
	}
	if (err instanceof MulterError || (err instanceof SyntaxError && 'status' in err && err.status === 400)) {
		res.status(HttpCode.BAD_REQUEST).json({ code: HttpCode.BAD_REQUEST, message: Message.INVALID_INPUT })
		return
	}
	console.error('Request failed:', err?.name ?? 'Unknown error')
	res.status(Errors.standard.code).json(Errors.standard)
}
app.use(handleRequestError)

export default app

import { NextFunction, Request, Response } from 'express'
import { promisify } from 'node:util'
import { MemberType } from '../libs/enums/member.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { T } from '../libs/types/common'
import { AdminRequest, LoginInput, Member, MemberInput } from '../libs/types/member'
import MemberService from '../models/Member.service'

const restaurantController: T = {}
const memberService = new MemberService()

restaurantController.verifySignupAccess = async (req: Request, res: Response, next: NextFunction) => {
	if (!(await memberService.hasRestaurant())) {
		next()
	} else if (req.accepts(['html', 'json']) === 'json') {
		throw new Errors(HttpCode.CONFLICT, Message.ADMIN_SETUP_COMPLETE)
	} else {
		res.redirect(303, '/admin/login')
	}
}

function saveRestaurantSession(req: AdminRequest, member: Member): Promise<void> {
	if (member.memberType !== MemberType.RESTAURANT) {
		throw new Errors(HttpCode.FORBIDDEN, Message.NOT_AUTHENTICATED)
	}

	req.session.member = {
		_id: member._id.toString(),
		memberNick: member.memberNick,
		memberType: member.memberType,
	}

	return new Promise((resolve, reject) => {
		req.session.save(err => {
			if (err) {
				delete req.session.member
				reject(err)
			} else {
				resolve()
			}
		})
	})
}

restaurantController.goHome = (req: Request, res: Response) => {
	try {
		console.log('Home Page')
		res.render('home')
	} catch (err) {
		console.log('Error, goHome:', err)
		res.redirect('/admin')
	}
}

restaurantController.getLogin = (req: Request, res: Response) => {
	try {
		console.log('Login Page')
		res.render('login')
	} catch (err) {
		console.log('Error, getLogin:', err)
		res.redirect('/admin')
	}
}

restaurantController.getSignup = (req: Request, res: Response) => {
	try {
		console.log('Signup Page')
		res.render('signup')
	} catch (err) {
		console.log('Error, getSignup:', err)
		res.redirect('/admin')
	}
}

restaurantController.processLogin = async (
	req: AdminRequest,
	res: Response,
) => {
	try {
		console.log('process Login')
		const input: LoginInput = req.body

		const memberService = new MemberService()
		const result = await memberService.processLogin(input)

		await saveRestaurantSession(req, result)
		res.redirect('/admin/product/all')
	} catch (err) {
		console.log('Error, processLogin:', err)
		const errorMessage =
			err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG
		res.status(err instanceof Errors ? err.code : HttpCode.INTERNAL_SERVER_ERROR)
			.render('login', { errorMessage })
	}
}

restaurantController.processSignup = async (
	req: AdminRequest,
	res: Response,
) => {
	try {
		console.log('process Signup')
		const file = req.file
		if (!file)
			throw new Errors(HttpCode.BAD_REQUEST, Message.SOMETHING_WENT_WRONG)

		const newMember: MemberInput = req.body
		newMember.memberImage = file.path.replace(/\\/g, '/')
		newMember.memberType = MemberType.RESTAURANT

		const memberService = new MemberService()
		const result = await memberService.processSignup(newMember)

		await saveRestaurantSession(req, result)
		res.redirect('/admin/product/all')
	} catch (err) {
		console.log('Error, processSignup:', err)
		const errorMessage =
			err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG
		res.status(err instanceof Errors ? err.code : HttpCode.INTERNAL_SERVER_ERROR)
			.render('signup', { errorMessage })
	}
}

restaurantController.logout = async (req: AdminRequest, res: Response) => {
	try {
		console.log('logout')
		if (req.session.apiMemberId) {
			delete req.session.member
			await promisify(req.session.save).call(req.session)
		} else {
			await promisify(req.session.destroy).call(req.session)
		}
		if (req.accepts(['html', 'json']) === 'json') res.status(204).end()
		else res.redirect(303, '/admin')
	} catch (err) {
		console.log('Error,logout', err)
		throw err
	}
}

restaurantController.getUsers = async (req: Request, res: Response) => {
	try {
		console.log('getUsers')

		const memberService = new MemberService()
		const result = await memberService.getUsers()

		res.render('users', { users: result })
	} catch (err) {
		console.log('ERROR, getUsers', err)
		res.redirect('/admin/login')
	}
}
restaurantController.updateChosenUser = async (req: Request, res: Response) => {
	try {
		console.log('updateChosenUser')
		const memberService = new MemberService()
		const result = await memberService.updateChosenUser(req.body)
		res.status(HttpCode.OK).json({ data: result })
	} catch (err) {
		console.log('Error, updateChosenUser', err)
		if (err instanceof Errors) res.status(err.code).json(err)
		else res.status(Errors.standard.code).json(Errors.standard)
	}
}

restaurantController.checkAuthSession = async (
	req: AdminRequest,
	res: Response,
) => {
	try {
		console.log('checkAuthSession')
		if (req.session?.member) {
			if (req.accepts(['html', 'json']) === 'json') {
				res.json({ member: req.session.member })
				return
			}
			const nickname = JSON.stringify(req.session.member.memberNick).replace(/</g, '\\u003c')
			res.send(`<script>alert(${nickname})</script>`)
		} else res.send(`<script> alert("${Message.NOT_AUTHENTICATED}")</script>`)
	} catch (err) {
		console.log('Error,checkAuthSession', err)
		res.send(err)
	}
}

restaurantController.verifyRestaurant = (
	req: AdminRequest,
	res: Response,
	next: NextFunction,
) => {
	if (req.session?.member?.memberType === MemberType.RESTAURANT) {
		req.member = req.session.member
		next()
	} else if (req.accepts(['html', 'json']) === 'json') {
		throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED)
	} else res.redirect(303, '/admin/login')
}

export default restaurantController

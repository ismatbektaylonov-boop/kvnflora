import { NextFunction, Request, Response } from 'express'
import { MemberType } from '../libs/enums/member.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { T } from '../libs/types/common'
import { AdminRequest, LoginInput, Member, MemberInput } from '../libs/types/member'
import MemberService from '../models/Member.service'

const restaurantController: T = {}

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
		const message =
			err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG
		res.send(
			`<script> alert("${message}");window.location.replace('/admin/login')</script>`,
		)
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
		newMember.memberImage = req.file?.path.replace(/\\/g, '')
		newMember.memberType = MemberType.RESTAURANT

		const memberService = new MemberService()
		const result = await memberService.processSignup(newMember)

		await saveRestaurantSession(req, result)
		res.redirect('/admin/product/all')
	} catch (err) {
		console.log('Error, processSignup:', err)
		const message =
			err instanceof Errors ? err.message : Message.SOMETHING_WENT_WRONG
		res.send(
			`<script> alert("${message}");window.location.replace('/admin/signup')</script>`,
		)
	}
}


restaurantController.logout = async (req: AdminRequest, res: Response) => {
	try {
		console.log('logout')
		req.session.destroy(function () {
			res.redirect('/admin')
		})
	} catch (err) {
		console.log('Error,logout', err)
		res.redirect('/admin')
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
		if (req.session?.member)
			res.send(`<script> alert("${req.session.member.memberNick}")</script>`)
		else res.send(`<script> alert("${Message.NOT_AUTHENTICATED}")</script>`)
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
	} else {
		const message = Message.NOT_AUTHENTICATED
		res.send(
			`<script> alert("${message}"); window.location.replace('/admin/login'); </script>`,
		)
	}
}

export default restaurantController

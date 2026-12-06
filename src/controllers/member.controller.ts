import { NextFunction, Request, Response } from 'express'
import { promisify } from 'node:util'
import Errors, { HttpCode, Message } from '../libs/Errors'
import { T } from '../libs/types/common'
import { ExtendedRequest, Member } from '../libs/types/member'
import MemberService from '../models/Member.service'

const memberService = new MemberService()
const memberController: T = {}

type OptionalMemberRequest = Request & { member?: Member }

async function saveMemberSession(req: Request, member: Member) {
	const adminMember = req.session.member
	await promisify(req.session.regenerate).call(req.session)
	req.session.member = adminMember
	req.session.apiMemberId = member._id.toString()
	await promisify(req.session.save).call(req.session)
}

memberController.signup = async (req: Request, res: Response) => {
	const member = await memberService.signup(req.body)
	await saveMemberSession(req, member)
	res.status(HttpCode.CREATED).json({ member })
}

memberController.login = async (req: Request, res: Response) => {
	const member = await memberService.login(req.body)
	await saveMemberSession(req, member)
	res.json({ member })
}

memberController.logout = async (req: Request, res: Response) => {
	delete req.session.apiMemberId
	await promisify(req.session.save).call(req.session)
	res.status(204).end()
}

memberController.retrieveAuth = async (req: OptionalMemberRequest, res: Response, next: NextFunction) => {
	const id = req.session.apiMemberId
	if (id) {
		const member = await memberService.getActiveMember(id)
		if (member) req.member = member
		else delete req.session.apiMemberId
	}
	next()
}

memberController.verifyAuth = (req: OptionalMemberRequest, res: Response, next: NextFunction) => {
	if (!req.member) throw new Errors(HttpCode.UNAUTHORIZED, Message.NOT_AUTHENTICATED)
	next()
}

memberController.getRestaurant = async (req: Request, res: Response) => {
	res.json(await memberService.getRestaurant())
}

memberController.getTopUsers = async (req: Request, res: Response) => {
	res.json(await memberService.getTopUsers())
}

memberController.getMemberDetail = (req: ExtendedRequest, res: Response) => {
	res.json({ member: req.member })
}

memberController.updateMember = async (req: ExtendedRequest, res: Response) => {
	const member = await memberService.updateMember(req.member._id, {
		...req.body,
		memberImage: req.file?.path.replace(/\\/g, '/'),
	})
	res.json({ member })
}

export default memberController

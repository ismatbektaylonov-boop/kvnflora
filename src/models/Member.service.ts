import * as bcrypt from 'bcryptjs'
import { ClientSession, Types } from 'mongoose'
import { toObjectId } from '../libs/config'
import { MemberStatus, MemberType } from '../libs/enums/member.enum'
import Errors, { HttpCode, Message } from '../libs/Errors'
import {
	LoginInput,
	Member,
	MemberInput,
	MemberUpdateInput,
} from '../libs/types/member'
import MemberModel from '../schema/Member.model'

class MemberService {
	private readonly memberModel

	constructor() {
		this.memberModel = MemberModel
	}

	/** SPA */

	public async signup(input: MemberInput): Promise<Member> {
		if (
			typeof input?.memberNick !== 'string' ||
			!input.memberNick.trim() ||
			typeof input.memberPhone !== 'string' ||
			!input.memberPhone.trim() ||
			typeof input.memberPassword !== 'string' ||
			!input.memberPassword ||
			Buffer.byteLength(input.memberPassword) > 72
		) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}

		const password = await bcrypt.hash(input.memberPassword, 10)
		try {
			const result = await this.memberModel.create({
				memberNick: input.memberNick.trim(),
				memberPhone: input.memberPhone.trim(),
				memberPassword: password,
				memberType: MemberType.USER,
				memberAddress:
					typeof input.memberAddress === 'string'
						? input.memberAddress
						: undefined,
				memberDesc:
					typeof input.memberDescription === 'string'
						? input.memberDescription
						: undefined,
			})
			const { memberPassword, ...member } = result.toObject()
			return member
		} catch (err) {
			if (
				err &&
				typeof err === 'object' &&
				'code' in err &&
				err.code === 11000
			) {
				throw new Errors(HttpCode.BAD_REQUEST, Message.USED_NICK_PHONE)
			}
			throw err
		}
	}

	public async login(input: LoginInput): Promise<Member> {
		return this.loginAs(input, MemberType.USER)
	}

	private async loginAs(
		input: LoginInput,
		memberType: MemberType,
	): Promise<Member> {
		if (
			typeof input?.memberNick !== 'string' ||
			typeof input.memberPassword !== 'string'
		) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}
		const member = await this.memberModel
			.findOne({
				memberNick: input.memberNick,
				memberType,
				memberStatus: { $ne: MemberStatus.DELETE },
			})
			.select('+memberPassword')
			.lean()
			.exec()
		if (!member) {
			throw new Errors(HttpCode.NOT_FOUND, Message.NO_MEMBER_NICK)
		} else if (member.memberStatus === MemberStatus.BLOCK) {
			throw new Errors(HttpCode.FORBIDDEN, Message.BLOCKED_USER)
		}

		const isMatch = await bcrypt.compare(
			input.memberPassword,
			member.memberPassword,
		)

		if (!isMatch) {
			throw new Errors(HttpCode.UNAUTHORIZED, Message.WRONG_PASSWORD)
		}

		const { memberPassword, ...profile } = member
		return profile
	}

	public async getRestaurant() {
		const restaurant = await this.memberModel
			.findOne({
				memberType: MemberType.RESTAURANT,
				memberStatus: { $nin: [MemberStatus.BLOCK, MemberStatus.DELETE] },
			})
			.select('memberNick memberImage memberAddress memberDesc')
			.lean()
			.exec()
		if (!restaurant) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
		return restaurant
	}

	public getTopUsers() {
		return this.memberModel
			.find({
				memberType: MemberType.USER,
				memberStatus: { $nin: [MemberStatus.BLOCK, MemberStatus.DELETE] },
			})
			.select('memberNick memberImage memberPoints')
			.sort({ memberPoints: -1, _id: 1 })
			.limit(10)
			.lean()
			.exec()
	}

	public getActiveMember(id: string): Promise<Member | null> {
		return this.memberModel
			.findOne({
				_id: toObjectId(id),
				memberType: MemberType.USER,
				memberStatus: { $nin: [MemberStatus.BLOCK, MemberStatus.DELETE] },
			})
			.lean()
			.exec()
	}

	public async updateMember(
		id: Types.ObjectId,
		input: Partial<MemberInput> & { memberDesc?: string },
	) {
		const fields = [
			'memberNick',
			'memberPhone',
			'memberAddress',
			'memberImage',
		] as const
		const updates: Record<string, string> = {}
		for (const field of fields) {
			const value = input[field]
			if (value === undefined) continue
			if (
				typeof value !== 'string' ||
				(['memberNick', 'memberPhone'].includes(field) && !value.trim())
			) {
				throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
			}
			updates[field] = value.trim()
		}
		const description = input.memberDesc ?? input.memberDescription
		if (description !== undefined) {
			if (typeof description !== 'string')
				throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
			updates.memberDesc = description
		}
		if (Object.keys(updates).length === 0)
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)

		try {
			const result = await this.memberModel
				.findOneAndUpdate(
					{
						_id: id,
						memberType: MemberType.USER,
						memberStatus: { $nin: [MemberStatus.BLOCK, MemberStatus.DELETE] },
					},
					{ $set: updates },
					{ returnDocument: 'after', runValidators: true },
				)
				.lean()
				.exec()
			if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)
			return result
		} catch (err) {
			if (
				err &&
				typeof err === 'object' &&
				'code' in err &&
				err.code === 11000
			) {
				throw new Errors(HttpCode.BAD_REQUEST, Message.USED_NICK_PHONE)
			}
			throw err
		}
	}

	public async addUserPoint(memberId: Types.ObjectId, session: ClientSession) {
		const result = await this.memberModel.updateOne(
			{
				_id: memberId,
				memberType: MemberType.USER,
				memberStatus: { $nin: [MemberStatus.BLOCK, MemberStatus.DELETE] },
			},
			{ $inc: { memberPoints: 1 } },
			{ session },
		)
		if (!result.matchedCount)
			throw new Errors(HttpCode.FORBIDDEN, Message.NOT_AUTHENTICATED)
	}

	/** SSR */
	public async hasRestaurant(): Promise<boolean> {
		return !!(await this.memberModel.exists({ memberType: MemberType.RESTAURANT }))
	}

	public async processSignup(input: MemberInput): Promise<Member> {
		if (await this.hasRestaurant()) {
			throw new Errors(HttpCode.CONFLICT, Message.ADMIN_SETUP_COMPLETE)
		}
		await this.memberModel.init()

		const salt = await bcrypt.genSalt()
		input.memberPassword = await bcrypt.hash(input.memberPassword, salt)

		try {
			const result = await this.memberModel.create({
				memberNick: input.memberNick,
				memberPhone: input.memberPhone,
				memberPassword: input.memberPassword,
				memberImage: input.memberImage,
				memberType: MemberType.RESTAURANT,
			})
			result.memberPassword = ''
			return result as Member
		} catch (err) {
			if (err && typeof err === 'object' && 'code' in err && err.code === 11000 && await this.hasRestaurant()) {
				throw new Errors(HttpCode.CONFLICT, Message.ADMIN_SETUP_COMPLETE)
			}
			throw new Errors(HttpCode.BAD_REQUEST, Message.CREATE_FAILED)
		}
	}

	public async processLogin(input: LoginInput): Promise<Member> {
		return this.loginAs(input, MemberType.RESTAURANT)
	}

	public async getUsers(): Promise<Member[]> {
		const result = await this.memberModel
			.find({ memberType: MemberType.USER })
			.exec()
		if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)

		return result as Member[]
	}

	public async updateChosenUser(input: MemberUpdateInput): Promise<Member> {
		const id = toObjectId(input?._id)
		if (
			!input.memberStatus ||
			!Object.values(MemberStatus).includes(input.memberStatus)
		) {
			throw new Errors(HttpCode.BAD_REQUEST, Message.INVALID_INPUT)
		}

		const result = await this.memberModel
			.findOneAndUpdate(
				{ _id: id, memberType: MemberType.USER },
				{ $set: { memberStatus: input.memberStatus } },
				{ returnDocument: 'after', runValidators: true },
			)
			.exec()
		if (!result) throw new Errors(HttpCode.NOT_FOUND, Message.NO_DATA_FOUND)

		return result as Member
	}
}

export default MemberService

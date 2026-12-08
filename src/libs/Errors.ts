export enum HttpCode {
	OK = 200,
	CREATED = 201,
	NOT_MODIFIED = 304,
	BAD_REQUEST = 400,
	UNAUTHORIZED = 401,
	FORBIDDEN = 403,
	NOT_FOUND = 404,
	CONFLICT = 409,
	INTERNAL_SERVER_ERROR = 500,
}

export enum Message {
	SOMETHING_WENT_WRONG = 'Something went wrong!',
	NO_DATA_FOUND = 'No data is found!',
	CREATE_FAILED = 'Create is failed!',
	UPDATE_FAILED = 'Update is failed!',
	INVALID_SIGNATURE_CATEGORY = 'Only bouquets and flower boxes can be included in the Signature Collection.',
	PRODUCT_EDIT_CONFLICT = 'This product changed while you were editing it. Reload it before saving.',
	INVALID_INPUT = 'Please check the information you entered.',
	INVALID_ORDER_STATUS = 'This order cannot move to that status.',
	PRODUCT_UNAVAILABLE = 'One or more products are unavailable in the requested quantity.',
	ADMIN_SETUP_COMPLETE = 'The flower shop account already exists. Please log in.',

	USED_NICK_PHONE = 'You are inserting already used nick or phone!',
	NO_MEMBER_NICK = 'No member with that memberNick!',
	WRONG_PASSWORD = 'Wrong password, please try again!',

	BLOCKED_USER = 'You have been blocked, contact to admin',
	NOT_AUTHENTICATED = 'You are not authenticated,Please login first',
}

class Errors extends Error {
	public code: HttpCode
	public message: Message

	static standard = {
		code: HttpCode.INTERNAL_SERVER_ERROR,
		message: Message.SOMETHING_WENT_WRONG,
	}

	constructor(statusCode: HttpCode, statusMessage: Message) {
		super()
		this.code = statusCode
		this.message = statusMessage
	}
}

export default Errors

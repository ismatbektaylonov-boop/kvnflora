import 'dotenv/config'
import mongoose from 'mongoose'
import app from './app'
import ViewModel from './schema/View.model'

mongoose
	.connect(process.env.MONGO_URL as string, {})
	.then(async () => {
		await ViewModel.init()
		console.log('MongoDB connection succeed')
		const port = Number(process.env.PORT ?? 7001)
		const server = app.listen(port)
		server.once('listening', () => {
			const address = server.address()
			const listeningPort = typeof address === 'object' && address ? address.port : port
			console.log(`Server is running successfully on port ${listeningPort}`)
			console.log(`Admin project on http://localhost:${listeningPort}/admin\n`)
		})
		server.once('error', error => {
			console.error('HTTP server failed to start:', error.message)
			process.exit(1)
		})
	})
	.catch(err => {
		console.error('MongoDB initialization failed:', err.name)
		process.exit(1)
	})

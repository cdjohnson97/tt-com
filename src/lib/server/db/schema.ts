import { boolean, customType, date as day, index, integer, jsonb, pgTable, primaryKey, smallint, text, time, timestamp, uniqueIndex, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { NoticeData, NoticeKind } from '../../notices';
import type { CategoryKind, Duration, OfferType, PriceUnit } from '../../catalog';
import type { ReportReason } from '../../reports';

export type Channel = 'whatsapp' | 'sms';
const date = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

const bytea = customType<{ data: Uint8Array }>({ dataType: () => 'bytea' });
export const photos = pgTable('photos', {
	name: text('name').primaryKey(),
	data: bytea('data').notNull(),
	createdAt: date('created_at').notNull().defaultNow()
});

export const users = pgTable('users', {
	id: uuid('id').primaryKey().defaultRandom(),
	// Vide une fois le compte supprimé, pour que le numéro puisse resservir.
	phone: text('phone').unique(),
	name: text('name').notNull(),
	city: text('city').notNull(),
	district: text('district').notNull(),
	trades: text('trades').array().notNull().default([]),
	photo: text('photo'),
	adult: boolean('adult').notNull(),
	example: boolean('example').notNull().default(false),
	createdAt: date('created_at').notNull().defaultNow(),
	deletedAt: date('deleted_at'),
	pinHash: text('pin_hash'),
	pinAttempts: integer('pin_attempts').notNull().default(0),
	lastActiveAt: date('last_active_at').notNull().defaultNow(),
	role: text('role').$type<'user' | 'admin'>().notNull().default('user'),
	totpSecret: text('totp_secret'),
	totpStep: integer('totp_step'),
	suspendedAt: date('suspended_at'),
	suspendedReason: text('suspended_reason')
});

export const sessions = pgTable('sessions', {
	tokenHash: text('token_hash').primaryKey(),
	userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
	expiresAt: date('expires_at').notNull(),
	device: text('device'),
	createdAt: date('created_at').notNull().defaultNow(),
	lastUsedAt: date('last_used_at').notNull().defaultNow(),
	adminVerifiedAt: date('admin_verified_at')
});

export const loginCodes = pgTable(
	'login_codes',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		phone: text('phone').notNull(),
		codeHash: text('code_hash').notNull(),
		ipHash: text('ip_hash'),
		attempts: integer('attempts').notNull().default(0),
		createdAt: date('created_at').notNull(),
		usedAt: date('used_at'),
		channel: text('channel').$type<Channel>().notNull().default('whatsapp')
	},
	(t) => [index('login_codes_phone').on(t.phone, t.createdAt), index('login_codes_ip').on(t.ipHash, t.createdAt)]
);

export const rateLimits = pgTable(
	'rate_limits',
	{
		key: text('key').notNull(),
		windowStart: date('window_start').notNull(),
		count: integer('count').notNull().default(0)
	},
	(t) => [primaryKey({ columns: [t.key, t.windowStart] })]
);

export const offers = pgTable(
	'offers',
	{
		id: uuid('id').primaryKey().defaultRandom(),
		authorId: uuid('author_id').notNull().references(() => users.id),
		type: text('type').$type<OfferType>().notNull(),
		category: text('category').notNull(),
		title: text('title').notNull(),
		description: text('description').notNull(),
		price: integer('price').notNull(),
		priceUnit: text('price_unit').$type<PriceUnit>().notNull(),
		duration: text('duration').$type<Duration>().notNull(),
		city: text('city').notNull(),
		district: text('district').notNull(),
		photo: text('photo'),
		searchText: text('search_text').notNull(),
		status: text('status').$type<'open' | 'filled' | 'closed' | 'removed'>().notNull().default('open'),
		submissionKey: text('submission_key').notNull(),
		example: boolean('example').notNull().default(false),
		createdAt: date('created_at').notNull(),
		expiresAt: date('expires_at').notNull()
	},
	(t) => [
		uniqueIndex('offers_submission').on(t.authorId, t.submissionKey),
		index('offers_place').on(t.city, t.status, t.createdAt)
	]
);

export const conversations = pgTable('conversations', {
	id: uuid('id').primaryKey().defaultRandom(),
	offerId: uuid('offer_id').references(() => offers.id),
	businessId: uuid('business_id').references((): AnyPgColumn => businesses.id),
	starterId: uuid('starter_id').notNull().references(() => users.id),
	ownerId: uuid('owner_id').notNull().references(() => users.id),
	lastMessageAt: date('last_message_at').notNull().defaultNow(),
	starterReadAt: date('starter_read_at'),
	ownerReadAt: date('owner_read_at'),
	createdAt: date('created_at').notNull().defaultNow()
}, (t) => [uniqueIndex('conversations_offer_id_starter_id_key').on(t.offerId, t.starterId)]);

export const messages = pgTable('messages', {
	id: uuid('id').primaryKey().defaultRandom(),
	conversationId: uuid('conversation_id').notNull().references(() => conversations.id),
	authorId: uuid('author_id').notNull().references(() => users.id),
	body: text('body').notNull(),
	clientKey: text('client_key').notNull(),
	createdAt: date('created_at').notNull().defaultNow()
}, (t) => [uniqueIndex('messages_author_id_client_key_key').on(t.authorId, t.clientKey), index('messages_conversation').on(t.conversationId, t.createdAt)]);

export type ApplicationStatus = 'sent' | 'chosen' | 'rejected' | 'withdrawn';
export const applications = pgTable('applications', {
	id: uuid('id').primaryKey().defaultRandom(),
	offerId: uuid('offer_id').notNull().references(() => offers.id),
	userId: uuid('user_id').notNull().references(() => users.id),
	conversationId: uuid('conversation_id').notNull().unique().references(() => conversations.id),
	message: text('message').notNull(),
	status: text('status').$type<ApplicationStatus>().notNull().default('sent'),
	createdAt: date('created_at').notNull().defaultNow(),
	decidedAt: date('decided_at')
}, (t) => [uniqueIndex('applications_offer_id_user_id_key').on(t.offerId, t.userId)]);

export const blocks = pgTable('blocks', {
	blockerId: uuid('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
	blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
	createdAt: date('created_at').notNull().defaultNow()
}, (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] })]);

export const notifications = pgTable('notifications', {
	id: uuid('id').primaryKey().defaultRandom(),
	userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
	kind: text('kind').$type<NoticeKind>().notNull(),
	data: jsonb('data').$type<NoticeData>().notNull().default({}),
	readAt: date('read_at'),
	createdAt: date('created_at').notNull().defaultNow()
});

export const pushSubscriptions = pgTable('push_subscriptions', {
	id: uuid('id').primaryKey().defaultRandom(),
	userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
	sessionHash: text('session_hash').notNull().references(() => sessions.tokenHash, { onDelete: 'cascade' }),
	endpoint: text('endpoint').notNull().unique(),
	p256dh: text('p256dh').notNull(),
	auth: text('auth').notNull(),
	createdAt: date('created_at').notNull().defaultNow()
});

export type BusinessStatus = 'pending' | 'approved' | 'rejected' | 'removed';
export const businesses = pgTable('businesses', {
	id: uuid('id').primaryKey().defaultRandom(),
	ownerId: uuid('owner_id').notNull().unique().references(() => users.id),
	name: text('name').notNull(),
	category: text('category').notNull(),
	city: text('city').notNull(),
	district: text('district').notNull(),
	landmark: text('landmark'),
	description: text('description').notNull(),
	searchText: text('search_text').notNull(),
	status: text('status').$type<BusinessStatus>().notNull().default('pending'),
	rejectionReason: text('rejection_reason'),
	reviewedBy: uuid('reviewed_by').references(() => users.id),
	reviewedAt: date('reviewed_at'),
	example: boolean('example').notNull().default(false),
	updatedAt: date('updated_at').notNull().defaultNow(),
	createdAt: date('created_at').notNull().defaultNow()
});
const business = () => uuid('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' });

export const businessPhotos = pgTable('business_photos', {
	id: uuid('id').primaryKey().defaultRandom(),
	businessId: business(),
	photo: text('photo').notNull(),
	position: smallint('position').notNull()
});
export const businessPrices = pgTable('business_prices', {
	id: uuid('id').primaryKey().defaultRandom(),
	businessId: business(),
	service: text('service').notNull(),
	price: integer('price').notNull(),
	position: smallint('position').notNull()
});
export const businessHours = pgTable('business_hours', {
	id: uuid('id').primaryKey().defaultRandom(),
	businessId: business(),
	weekday: smallint('weekday').notNull(),
	opens: time('opens').notNull(),
	closes: time('closes').notNull()
});
export const partnerships = pgTable('partnerships', {
	id: uuid('id').primaryKey().defaultRandom(),
	businessId: uuid('business_id').notNull().references(() => businesses.id),
	startsOn: day('starts_on').notNull(),
	endsOn: day('ends_on').notNull(),
	amount: integer('amount').notNull(),
	paymentRef: text('payment_ref'),
	activatedBy: uuid('activated_by').notNull().references(() => users.id),
	stoppedAt: date('stopped_at'),
	createdAt: date('created_at').notNull().defaultNow()
});
export const promotions = pgTable('promotions', {
	id: uuid('id').primaryKey().defaultRandom(),
	businessId: uuid('business_id').notNull().references(() => businesses.id),
	service: text('service').notNull(),
	normalPrice: integer('normal_price').notNull(),
	ttPrice: integer('tt_price').notNull(),
	conditions: text('conditions'),
	maxCodes: integer('max_codes'),
	status: text('status').$type<'active' | 'stopped' | 'removed'>().notNull().default('active'),
	endsAt: date('ends_at').notNull(),
	createdAt: date('created_at').notNull().defaultNow()
});
export const promoCodes = pgTable('promo_codes', {
	id: uuid('id').primaryKey().defaultRandom(),
	promotionId: uuid('promotion_id').notNull().references(() => promotions.id),
	userId: uuid('user_id').notNull().references(() => users.id),
	code: text('code').notNull().unique(),
	createdAt: date('created_at').notNull().defaultNow(),
	expiresAt: date('expires_at').notNull(),
	usedAt: date('used_at'),
	cancelledAt: date('cancelled_at')
});
export const businessVisits = pgTable('business_visits', {
	businessId: business(),
	day: day('day').notNull(),
	visitorHash: text('visitor_hash').notNull()
}, (t) => [primaryKey({ columns: [t.businessId, t.day, t.visitorHash] })]);
export const adminActions = pgTable('admin_actions', {
	id: uuid('id').primaryKey().defaultRandom(),
	adminId: uuid('admin_id').notNull().references(() => users.id),
	action: text('action').notNull(),
	targetTable: text('target_table').notNull(),
	targetId: text('target_id').notNull(),
	details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
	createdAt: date('created_at').notNull().defaultNow()
});

export const cities = pgTable('cities', { name: text('name').primaryKey(), position: smallint('position').notNull(), active: boolean('active').notNull().default(true) });
export const districts = pgTable('districts', {
	city: text('city').notNull().references(() => cities.name, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	position: smallint('position').notNull()
}, (t) => [primaryKey({ columns: [t.city, t.name] })]);
export const categories = pgTable('categories', {
	slug: text('slug').primaryKey(),
	label: text('label').notNull(),
	short: text('short'),
	kind: text('kind').$type<CategoryKind>().notNull(),
	icon: text('icon').notNull(),
	words: text('words').notNull().default(''),
	position: smallint('position').notNull(),
	active: boolean('active').notNull().default(true)
});
export const reports = pgTable('reports', {
	id: uuid('id').primaryKey().defaultRandom(),
	reporterId: uuid('reporter_id').notNull().references(() => users.id),
	offerId: uuid('offer_id').references(() => offers.id),
	businessId: uuid('business_id').references(() => businesses.id),
	promotionId: uuid('promotion_id').references(() => promotions.id),
	conversationId: uuid('conversation_id').references(() => conversations.id),
	targetUserId: uuid('target_user_id').references(() => users.id),
	reason: text('reason').$type<ReportReason>().notNull(),
	details: text('details'),
	status: text('status').$type<'open' | 'accepted' | 'dismissed'>().notNull().default('open'),
	handledBy: uuid('handled_by').references(() => users.id),
	handledAt: date('handled_at'),
	createdAt: date('created_at').notNull().defaultNow()
});

/** Where a notification leads. */
export type NoticePage = '/' | '/meals' | '/money' | '/balances' | '/members' | '/account'

/** `announcement` and `rules` are listed under Sent. Only one unread `meals` notice per sender is kept. */
export type NoticeTopic = 'announcement' | 'rules' | 'meals'

export type NoticeAnswer = 'agreed' | 'declined'

export const MAX_NOTICE_LENGTH = 1000

/** Still waiting for the person to read it or, if it asks for one, to answer. */
export const needsAttention = (n: { readAt: string | null; needsConsent: boolean; answer: NoticeAnswer | null }) => (n.needsConsent ? n.answer === null : n.readAt === null)

// Policy pages (/legal/<slug>). Statements about data, storage and security
// describe what the product does today, so change them together with the code.
// Terms such as refunds and time limits are business decisions: the owner
// must confirm them (and have them checked) before relying on them.

import { CONTACT, MARKETING_MESSAGE_PRICE } from './content';

export const LEGAL_UPDATED = '31 December 2026';

export type Block = string | { list: string[] } | { table: { head: string[]; rows: string[][] } };
export interface LegalSection {
  id: string;
  title: string;
  body: Block[];
}
export interface LegalPage {
  slug: string;
  title: string;
  /** Short name for the footer. */
  short: string;
  description: string;
  /** The page in a few lines, shown first. */
  summary: string[];
  sections: LegalSection[];
}

const contactLine = `Message or call ${CONTACT.name} on WhatsApp at ${CONTACT.phoneDisplay}.`;

export const LEGAL_PAGES: LegalPage[] = [
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    short: 'Privacy Policy',
    description: 'What information Flowza collects, why, who processes it, how long it is kept, and how to ask for access, correction or deletion.',
    summary: [
      'Your customer data belongs to you. We use it only to run Flowza for you.',
      'We do not sell personal data. Our public website uses Meta Pixel to measure our ads. The CRM does not.',
      'You can ask us to give you, correct or delete your data at any time.',
    ],
    sections: [
      {
        id: 'who',
        title: 'Who this policy covers',
        body: [
          'This policy covers the Flowza website and the Flowza WhatsApp CRM (“Flowza”, “we”, “us”). It covers two groups of people:',
          { list: [
            'Account users: business owners and team members who sign in to Flowza. For their information, we decide how and why it is used.',
            'Your contacts: the customers and leads a business manages in Flowza. The business decides how and why their information is used. We process it for the business, on its instructions.',
          ] },
          'If you received a WhatsApp message from a business that uses Flowza, please contact that business first. It controls your information and can correct or delete it.',
        ],
      },
      {
        id: 'collect',
        title: 'Information we handle',
        body: [
          { table: { head: ['Type', 'Examples'], rows: [
            ['Account details', 'Name, email address, encrypted password, role, and sign-in times'],
            ['Contacts', 'Name, phone number, email, company, tags, notes and any extra fields the business adds'],
            ['Conversations', 'WhatsApp messages, media, voice notes, delivery status, and any transcripts or translations made from them'],
            ['Sales and service records', 'Callback requests, journeys, deals, payments the business records, and payment screenshots its customers send'],
            ['AI chats', 'Questions asked to the AI assistant, files added to them, and the answers'],
            ['Connections', 'WhatsApp access tokens and AI keys, stored encrypted'],
            ['Demo requests', 'The name, phone number, business name and preferred time you enter in our free demo form, and which button or ad you came from'],
            ['Website visits', 'On our public pages only: pages viewed, whether a demo form was sent (not what you typed), and browser details, collected by Meta Pixel'],
            ['Technical data', 'Cookies needed to stay signed in, and server logs used to find faults and abuse'],
          ] } },
          'Flowza does not process card payments. Plans are paid by UPI through your own payment app, so we never see your card number, bank password or UPI PIN.',
        ],
      },
      {
        id: 'use',
        title: 'How we use it',
        body: [
          { list: [
            'To provide the service: show chats, send the messages you ask for, run your journeys and keep your records.',
            'To keep it secure: check sign-ins, apply roles, and stop misuse.',
            'To arrange the demo you asked for: we call or message you about it.',
            'To support you: answer questions, fix faults, and tell you about important changes.',
            'To measure our own ads: see how many visitors from an ad ask for a demo.',
            'To meet legal duties, such as keeping payment records.',
          ] },
          'We do not sell personal data. We do not use your contacts to market our own services.',
        ],
      },
      {
        id: 'ai',
        title: 'AI features',
        body: [
          'AI features are optional. They work with an AI provider that the business chooses and connects with its own key. When someone uses an AI feature, the text, voice note or image it needs is sent to that provider, and the provider’s own terms apply to it.',
          'AI answers can be wrong. Please check them before acting on them.',
        ],
      },
      {
        id: 'share',
        title: 'Who processes data for us',
        body: [
          'We share data only with the services needed to run Flowza, or when the law requires it:',
          { table: { head: ['Service', 'What it does'], rows: [
            ['Meta (WhatsApp Business Platform)', 'Delivers and receives WhatsApp messages'],
            ['Meta (Meta Pixel)', 'Measures visits and demo requests on our public website, and may use them to show our ads. It is not loaded on the sign-in pages or inside the CRM, and never receives what you type in the demo form, or your contacts, chats or payments'],
            ['Supabase', 'Database, file storage and sign-in'],
            ['Vercel', 'Runs the website and application'],
            ['Google Cloud', 'Runs scheduled work, such as timed broadcasts and journeys'],
            ['Cloudflare', 'May check that a sign-in comes from a person and not a bot'],
            ['The AI provider you connect', 'Processes AI requests, only if you turn AI on'],
          ] } },
          'These services may store or process data outside India. By using Flowza you ask us to process data in this way.',
        ],
      },
      {
        id: 'keep',
        title: 'How long we keep it',
        body: [
          { list: [
            'Account, contact and conversation data: while the account is active, or until you delete it or ask us to.',
            'Demo requests: while we are in touch with you about Flowza, or until you ask us to delete them.',
            'AI assistant chats: moved to an archive after 90 days without use, and deleted after 365 days.',
            'Sign-in sessions: at most 30 days, then you sign in again.',
            'Payment and tax records: as long as the law requires.',
          ] },
          'What happens when an account closes is explained on the Account closure and data deletion page.',
        ],
      },
      {
        id: 'rights',
        title: 'Your rights',
        body: [
          'You may ask for a copy of your personal data, ask us to correct or delete it, withdraw consent, name someone to act for you, or raise a complaint. These rights include those given by India’s Digital Personal Data Protection Act, 2023, as it comes into force.',
          'If the request is about data a business holds about you in Flowza, we will pass it to that business and help it respond.',
        ],
      },
      {
        id: 'children',
        title: 'Children',
        body: ['Flowza is made for businesses. People under 18 may not open an account. A business that messages families must have a parent’s or guardian’s permission before it stores a child’s information.'],
      },
      {
        id: 'contact',
        title: 'Questions and complaints',
        body: [`${contactLine} Please say that it is about privacy, so it reaches the right person quickly.`, 'If we change this policy in an important way, we will update the date on this page and tell account owners before the change applies.'],
      },
    ],
  },
  {
    slug: 'terms',
    title: 'Terms and Conditions',
    short: 'Terms & Conditions',
    description: 'The agreement between Flowza and the businesses that use it: accounts, plans, fair use, data, availability and liability.',
    summary: [
      'Plans are monthly and paid in advance. There is no automatic renewal.',
      'You are responsible for having permission to message the people you contact.',
      'You own your data. We own the software.',
    ],
    sections: [
      { id: 'agreement', title: 'The agreement', body: ['These terms apply when you use the Flowza website or application. If you use Flowza for a business, you confirm that you may accept these terms for it. If you do not agree, please do not use Flowza.'] },
      {
        id: 'service',
        title: 'What Flowza provides',
        body: [
          'Flowza is a WhatsApp CRM. Depending on your plan, it includes a shared inbox, contacts, journeys, broadcasts, callbacks, payment records, AI tools, team roles, and an API.',
          'Flowza works on the official WhatsApp Business Platform, run by Meta. Flowza is an independent service and is not owned or endorsed by Meta or WhatsApp.',
        ],
      },
      {
        id: 'account',
        title: 'Your account',
        body: [{ list: [
          'Give correct details and keep them up to date.',
          'Keep passwords and keys private. Give each team member their own login.',
          'You are responsible for what your team does in your account.',
          'Tell us at once if you think someone else has access.',
        ] }],
      },
      {
        id: 'payment',
        title: 'Plans and payment',
        body: [
          { list: [
            'Prices are shown on our pricing section, in Indian rupees, for one month of use.',
            'You pay in advance. Your account is activated once we confirm the payment.',
            'We do not charge you automatically. To continue, you pay again for the next month.',
            `WhatsApp message charges are separate and set by Meta (currently about ${MARKETING_MESSAGE_PRICE} for each marketing message in India). Charges from the AI provider you connect are also separate.`,
            'If a payment is overdue, we may pause the account after telling you.',
            'If we change a price, the new price applies only from your next month.',
          ] },
          'Refunds are covered by our Refund and Cancellation Policy.',
        ],
      },
      {
        id: 'your-duties',
        title: 'Using it responsibly',
        body: [
          'You must follow the law, the WhatsApp Business and Commerce policies, and our Messaging and Acceptable Use Policy. In particular, message only people who agreed to hear from you, and stop when they ask.',
          'Meta may limit, reject or ban a number or a message template. That is Meta’s decision, and we cannot reverse it.',
        ],
      },
      {
        id: 'data',
        title: 'Your data',
        body: ['Your contacts, messages and records stay yours. You allow us to store and process them to provide the service. You confirm that you have the right to put that data in Flowza. Our Privacy Policy explains how we handle it.'],
      },
      {
        id: 'ownership',
        title: 'Our software',
        body: ['The Flowza name, logo, design and service belong to us or our licensors. You may use the service while your plan is active. Some parts of Flowza are built on open-source software, which stays under its own licence.'],
      },
      {
        id: 'availability',
        title: 'Availability',
        body: ['We work to keep Flowza running and your data safe, but no online service is free of interruptions. Flowza depends on Meta, hosting providers and the internet. Messages may be delayed, refused or not delivered for reasons outside our control. We do not promise any particular sales result.'],
      },
      {
        id: 'liability',
        title: 'Limits of liability',
        body: [
          'As far as the law allows, Flowza is provided as it is. We are not liable for lost profit, lost business or other indirect loss. Our total liability for any claim is limited to the amount you paid us for the three months before the event.',
          'Nothing in these terms removes a right or liability that the law does not allow us to remove.',
        ],
      },
      {
        id: 'ending',
        title: 'Ending the agreement',
        body: ['You may stop at any time. We may suspend or close an account that breaks these terms, puts others at risk, or is unpaid. Unless there is an urgent risk, we will tell you first and give you a chance to fix it. The Account closure and data deletion page explains what happens to your data.'],
      },
      {
        id: 'law',
        title: 'Law and changes',
        body: ['The laws of India apply to these terms, and Indian courts have jurisdiction. We may update these terms. For an important change we will tell account owners before it applies.', contactLine],
      },
    ],
  },
  {
    slug: 'refunds',
    title: 'Refund and Cancellation Policy',
    short: 'Refund Policy',
    description: 'How to cancel a Flowza plan, when a payment is refunded, and how to ask for a refund.',
    summary: [
      'Cancel any time. Nothing renews on its own.',
      'Wrong or double payments, and payments for an account we could not activate, are refunded in full.',
      'A month that has already started is not refunded in part.',
    ],
    sections: [
      { id: 'before', title: 'Before you pay', body: ['You can book a free live demo and ask us anything before you buy. Please use it to check that Flowza fits your work.'] },
      { id: 'cancel', title: 'Cancelling', body: ['Plans run for one month and do not renew automatically. To cancel, simply do not pay for the next month. You can use Flowza until the paid month ends. If you tell us you are leaving, we can also help you take your data with you.'] },
      {
        id: 'refunded',
        title: 'When we refund in full',
        body: [{ list: [
          'You paid twice, or paid the wrong amount. We return the extra amount.',
          'You paid, but we could not activate your account.',
          'A serious fault on our side kept you from using Flowza for most of the paid month, and we could not fix it.',
        ] }],
      },
      {
        id: 'not-refunded',
        title: 'What we do not refund',
        body: [{ list: [
          'The rest of a month that has already started, if you change your mind.',
          'Charges paid to Meta for WhatsApp messages, or to an AI provider. They are not paid to us.',
          'Time lost because Meta limited or banned a number, or because an account broke our terms.',
          'Custom work that you approved and we have already delivered.',
        ] }],
      },
      {
        id: 'ask',
        title: 'How to ask for a refund',
        body: [
          `${contactLine} Send your business name, the payment date, the amount and the UPI reference number, within 7 days of the payment or the problem.`,
          'We reply within 3 working days. If we approve the refund, we send it to the account you paid from within 7 working days. Your bank may need a little longer to show it.',
          'This policy does not reduce any right you have under Indian consumer law.',
        ],
      },
    ],
  },
  {
    slug: 'acceptable-use',
    title: 'Messaging and Acceptable Use Policy',
    short: 'Messaging Policy',
    description: 'The rules for sending WhatsApp messages with Flowza: permission, opt-outs, forbidden content and what happens when rules are broken.',
    summary: ['Message only people who said yes.', 'Stop when someone asks you to stop.', 'No spam, scams or illegal content.'],
    sections: [
      { id: 'permission', title: 'Get permission first', body: ['Before you message someone, they must have given you their number and agreed to hear from your business on WhatsApp. Keep a record of when and how they agreed. Do not upload bought, rented or copied number lists.'] },
      { id: 'optout', title: 'Respect “stop”', body: ['When a person writes “stop” or “unsubscribe”, Flowza marks them as opted out and leaves them out of automated messages and broadcasts. Do not remove that mark, or message them from another number, unless they clearly ask to hear from you again.'] },
      {
        id: 'forbidden',
        title: 'What is not allowed',
        body: [{ list: [
          'Spam, scams, fake offers, or pretending to be someone else.',
          'Illegal goods or services, or anything WhatsApp’s Commerce Policy forbids.',
          'Threats, harassment, hate, sexual content, or anything that exploits children.',
          'Asking for passwords, OTPs, full card numbers or other secrets in a chat.',
          'False medical, financial or income promises.',
          'Trying to break into, overload, copy or resell Flowza without our permission.',
        ] }],
      },
      { id: 'meta', title: 'WhatsApp’s own rules', body: ['You must also follow the WhatsApp Business Messaging Policy, the WhatsApp Commerce Policy and Meta’s template rules. Outside the 24-hour customer window, WhatsApp accepts only approved templates.'] },
      { id: 'breaking', title: 'If the rules are broken', body: ['We may stop a campaign, limit features, or suspend the account. For serious or repeated misuse we may close it without a refund, and report it where the law requires.', `To report misuse: ${contactLine}`] },
    ],
  },
  {
    slug: 'data-deletion',
    title: 'Account Closure and Data Deletion',
    short: 'Account Closure & Data Deletion',
    description: 'How to close a Flowza account, take your data with you, and have your information deleted.',
    summary: ['You can close your account at any time.', 'Take your data first. Deletion cannot be undone.', 'We finish deletion requests within 30 days.'],
    sections: [
      {
        id: 'close',
        title: 'Closing your account',
        body: [
          'Only the account owner can close an account. To close it:',
          { list: [
            'Download the records you need, such as payments, or ask us for a copy of your data.',
            `Message us from the owner’s registered number or email. ${contactLine}`,
            'We confirm that the request is really from you, and agree on the closing date.',
            'Your team’s logins stop working, scheduled messages and journeys stop, and your WhatsApp connection is removed.',
          ] },
          'Your WhatsApp number and your Meta Business account stay yours. Closing Flowza does not delete them.',
        ],
      },
      {
        id: 'deleted',
        title: 'What we delete',
        body: ['Within 30 days of closing, we delete your contacts, conversations and media, notes, journeys, payment records and AI chats held in Flowza, together with your saved tokens and keys. Copies in backups are removed as those backups expire.'],
      },
      {
        id: 'kept',
        title: 'What we may keep',
        body: ['We keep only what the law requires, such as records of what you paid us, and what we need to settle a dispute or stop abuse. Messages already delivered stay in the WhatsApp chats of the people who received them. Meta keeps its own records under its own policy.'],
      },
      {
        id: 'one',
        title: 'Deleting one person’s data',
        body: [
          'A business can delete a contact in Flowza at any time. This also removes that contact’s conversation from Flowza.',
          'If you are a customer of a business that uses Flowza, ask that business to delete your information. If it does not answer, tell us the business name and your number, and we will help.',
        ],
      },
    ],
  },
  {
    slug: 'cookies',
    title: 'Cookie Policy',
    short: 'Cookie Policy',
    description: 'The cookies and browser storage Flowza uses: for sign-in, to remember your settings, and to measure our ads on the public website.',
    summary: ['Inside the CRM, we use only what the service needs.', 'On our public website, Meta Pixel sets cookies to measure our ads. You can block them.'],
    sections: [
      {
        id: 'used',
        title: 'What we store in your browser',
        body: [{ table: { head: ['What', 'Why', 'How long'], rows: [
          ['Sign-in cookies', 'Keep you signed in and protect your session', 'Until you sign out, at most 30 days'],
          ['Session start cookie', 'Remembers when you signed in, so old sessions end', 'At most 30 days'],
          ['Bot check (Cloudflare)', 'May check that a sign-in comes from a person', 'Set by Cloudflare, for a short time'],
          ['Meta Pixel (_fbp, _fbc)', 'On our public website only: tells Meta which visits and demo requests came from our ads. Meta may link them to your Facebook or Instagram account', 'Up to 90 days'],
          ['Your settings (local storage)', 'Remember choices such as light or dark mode and notification sounds', 'Until you clear them'],
        ] } }],
      },
      { id: 'control', title: 'Your control', body: ['You can delete or block cookies in your browser settings. If you block the sign-in cookies, you can read this website but you cannot use the application.', 'If you block the Meta Pixel cookies, everything on this website still works. You can also limit how Meta uses this activity in the Accounts Centre of your Facebook or Instagram account, under “Your activity off Meta technologies”.', 'If we add another tracker, we will update this page first and ask for consent where the law requires it.'] },
    ],
  },
  {
    slug: 'security',
    title: 'Security',
    short: 'Security',
    description: 'How Flowza protects your account and customer data: encryption, access rules, roles, and how to report a problem.',
    summary: ['Connections are encrypted, and saved keys are encrypted too.', 'Every account’s data is separated in the database itself.', 'You decide what each team member can see.'],
    sections: [
      {
        id: 'how',
        title: 'How we protect your data',
        body: [{ list: [
          'Encrypted connections: all traffic uses HTTPS.',
          'Encrypted keys: WhatsApp tokens and AI keys are encrypted with AES-256 before they are saved.',
          'Separate accounts: rules inside the database keep each business’s data apart, even if a screen has a fault.',
          'Roles: owners choose None, View or Edit for each area. Callers can be limited to their own leads.',
          'Sessions: everyone signs in again after 30 days at most.',
          'Checked messages: updates from Meta are accepted only when their signature is valid.',
        ] }],
      },
      { id: 'you', title: 'How you can help', body: [{ list: ['Use a strong password that you use nowhere else.', 'Give each person their own login, and remove people who leave.', 'Never share a one-time code, password or access key. We will never ask for one.'] }] },
      { id: 'incident', title: 'If something goes wrong', body: ['If we learn that your data was accessed without permission, we will act to stop it, tell the affected account owners without undue delay, and inform the authorities where the law requires.'] },
      { id: 'report', title: 'Report a security problem', body: [`${contactLine} Please describe the steps, give us time to fix it before telling others, and do not open or change other people’s data.`] },
    ],
  },
  {
    slug: 'contact',
    title: 'Contact and Support',
    short: 'Contact & Support',
    description: 'How to reach Flowza for a demo, support, billing, privacy requests or complaints.',
    summary: [`WhatsApp or call ${CONTACT.phoneDisplay}.`, 'One contact for sales, support, billing and privacy.'],
    sections: [
      { id: 'reach', title: 'Reach us', body: [`${CONTACT.name}, Flowza. Phone and WhatsApp: ${CONTACT.phoneDisplay}.`, 'WhatsApp is the quickest way, because you can send a screenshot with your question.'] },
      { id: 'send', title: 'What to send', body: [{ table: { head: ['About', 'Please include'], rows: [
        ['A demo', 'Your business name and what you use WhatsApp for'],
        ['A problem in Flowza', 'What you did, what happened, and a screenshot'],
        ['A payment or refund', 'Payment date, amount and UPI reference number'],
        ['Privacy or deletion', 'Your name, your number, and what you want us to do'],
      ] } }, 'Never send a password, OTP or access key.'] },
      { id: 'complaint', title: 'Complaints', body: ['If you are not happy with an answer, reply in the same chat and write “complaint”. It is looked at again, and we reply with a decision and the reason.'] },
    ],
  },
];

export const legalPage = (slug: string) => LEGAL_PAGES.find((p) => p.slug === slug);
export const legalHref = (slug: string) => `/legal/${slug}`;

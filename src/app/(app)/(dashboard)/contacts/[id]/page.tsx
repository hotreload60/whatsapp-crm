import { ContactProfile } from '@/components/contacts/profile/contact-profile';

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // key: another contact starts with empty forms.
  return <ContactProfile key={id} id={id} />;
}

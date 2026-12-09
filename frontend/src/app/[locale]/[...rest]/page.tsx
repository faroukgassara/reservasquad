import { notFound } from 'next/navigation';

/** Any address no page answers to shows the translated 404 of this language. */
export default function UnknownPage() {
    notFound();
}

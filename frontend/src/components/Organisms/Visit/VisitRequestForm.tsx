'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import Button from '@/components/Primitives/Button/Button';
import Icon from '@/components/Primitives/Icon/Icon';
import Input from '@/components/Primitives/Input/Input';
import { EButtonSize, EInputType, ESize, IconComponentsEnum } from '@/Enum/Enum';
import { useVisitSource } from '@/hooks/useVisitSource';
import { focusFirstInvalid } from '@/lib/focus-invalid';
import { formatGridDay } from '@/lib/format';
import { dateFromKey } from '@/lib/opening-calendar-api';
import {
    listText,
    nearDay,
    visitFormErrors,
    visitMoments,
    whatsappUrl,
    type VisitHours,
    type VisitMoment,
    type VisitProfile,
} from '@/lib/visit';
import { MAP_URL } from '@/lib/visit-seo';
import { useSourceWords } from './VisitWhatsAppLink';
import { VISIT_LINK, VISIT_ROOM_ID, VISIT_SUBMIT } from './visitStyles';

type Kind = 'VISIT' | 'ROOM';
type State = 'IDLE' | 'SENDING' | 'FAILED' | 'TOO_MANY';

const NO_ERRORS = { name: false, phone: false };
const PEOPLE_MAX = 200;

const subscribeHash = (changed: () => void) => {
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
};

/** A question answered with one tap. */
function Choices<T extends string>({
    legend,
    name,
    options,
    value,
    onChange,
}: Readonly<{ legend: string; name: string; options: { value: T; text: string }[]; value: T; onChange: (value: T) => void }>) {
    return (
        <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-gray-900">{legend}</legend>
            <div className="flex flex-wrap gap-2">
                {options.map((option) => (
                    <label key={option.value} className="cursor-pointer">
                        <input
                            type="radio"
                            name={name}
                            value={option.value}
                            checked={value === option.value}
                            onChange={() => onChange(option.value)}
                            className="peer sr-only"
                        />
                        <span className="flex h-11 items-center rounded-xl border border-(--ds-control-border) bg-white px-3.5 text-md text-gray-900 transition-colors duration-200 hover:border-gray-500 peer-checked:border-primary-500 peer-checked:bg-primary-500 peer-checked:font-semibold peer-checked:text-[#fff] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-(--ds-focus)">
                            {option.text}
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

interface VisitRequestFormProps {
    /** The next open days, and which one is today in Tunis. */
    days: string[];
    today: string;
    hours: VisitHours | null;
    profile: VisitProfile | null;
    defaultKind: Kind;
    /** False while the server cannot keep requests: the form then writes a WhatsApp message. */
    requestsOpen: boolean;
}

export default function VisitRequestForm({ days, today, hours, profile, defaultKind, requestsOpen }: Readonly<VisitRequestFormProps>) {
    const t = useTranslations('visit.form');
    const tMessage = useTranslations('visit.message');
    const locale = useLocale();
    const source = useVisitSource();
    const sourceWords = useSourceWords();
    const formRef = useRef<HTMLFormElement>(null);
    const doneRef = useRef<HTMLHeadingElement>(null);

    // "Demander une salle" elsewhere on the page is a link to #salle: it opens the form on that choice.
    const askedRoom = useSyncExternalStore(subscribeHash, () => window.location.hash === `#${VISIT_ROOM_ID}`, () => false);
    const [chosen, setChosen] = useState<Kind | null>(null);
    const kind = askedRoom ? 'ROOM' : (chosen ?? defaultKind);
    const choose = (value: Kind) => {
        // #salle leaves the address, so that the same link works again later.
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        setChosen(value);
    };

    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [date, setDate] = useState('');
    const [moment, setMoment] = useState<VisitMoment | ''>('');
    const [people, setPeople] = useState('');
    const [message, setMessage] = useState('');
    const [website, setWebsite] = useState('');
    const [errors, setErrors] = useState(NO_ERRORS);
    const [state, setState] = useState<State>('IDLE');
    // After a visit, the same person can still ask for a room.
    const [sent, setSent] = useState<Kind | null>(null);
    const done = sent === kind;

    useEffect(() => {
        if (done) doneRef.current?.focus();
    }, [done]);

    const dayText = (key: string): string => {
        const near = nearDay(key, today);
        if (near) return t(near);
        return formatGridDay(dateFromKey(key), locale, { weekday: 'short', day: 'numeric', month: 'short' });
    };

    const moments = date ? visitMoments(hours, date, new Date()) : [];
    const chosenMoment = moment && moments.includes(moment) ? moment : null;
    const peopleCount = kind === 'ROOM' && Number(people) >= 1 ? Math.min(Number(people), PEOPLE_MAX) : null;

    // Read later in WhatsApp: the date is written in full, never as "tomorrow".
    const writtenDate = date && formatGridDay(dateFromKey(date), locale, { weekday: 'long', day: 'numeric', month: 'long' });
    const written = [
        tMessage(kind === 'ROOM' ? 'room' : 'visit'),
        name.trim() && tMessage('name', { name: name.trim() }),
        date && tMessage('when', { when: listText([writtenDate, chosenMoment && t(chosenMoment).toLocaleLowerCase(locale)], locale) }),
        peopleCount && tMessage('people', { count: peopleCount }),
        message.trim(),
        sourceWords,
    ]
        .filter(Boolean)
        .join('\n');

    const send = async (event: FormEvent) => {
        event.preventDefault();
        const found = visitFormErrors({ name, phone });
        setErrors(found);
        if (found.name || found.phone) {
            focusFirstInvalid(formRef.current);
            return;
        }
        if (!requestsOpen) {
            window.open(whatsappUrl(written), '_blank', 'noopener');
            return;
        }
        setState('SENDING');
        try {
            const response = await fetch('/api/public/visit/requests', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    kind,
                    name: name.trim(),
                    phone,
                    locale,
                    ...(profile && { profile }),
                    ...(date && { wantedOn: date }),
                    ...(chosenMoment && { moment: chosenMoment }),
                    ...(peopleCount && { people: peopleCount }),
                    ...(message.trim() && { message: message.trim() }),
                    ...(source && { source: source.source }),
                    ...(website && { website }),
                }),
            });
            if (response.ok) {
                setState('IDLE');
                setSent(kind);
                return;
            }
            const answer = (await response.json().catch(() => null)) as { message?: string } | null;
            if (answer?.message === 'Invalid phone number') {
                setErrors({ ...NO_ERRORS, phone: true });
                setState('IDLE');
                focusFirstInvalid(formRef.current);
                return;
            }
            setState(response.status === 429 ? 'TOO_MANY' : 'FAILED');
        } catch {
            setState('FAILED');
        }
    };

    if (done) {
        return (
            <div role="status" className="py-2 tablet:py-6">
                <span className="flex size-14 items-center justify-center rounded-full bg-success-100">
                    <Icon name={IconComponentsEnum.check} size={ESize.lg} color="text-success-800" />
                </span>
                <h3 ref={doneRef} tabIndex={-1} className="ds-heading mt-6 font-heading text-display-md text-gray-900 outline-none">
                    {t('done', { name: name.trim() })}
                </h3>
                <p className="mt-3 max-w-[34rem] text-lg text-gray-600">
                    {t('doneText', { phone: `\u2066${phone.trim()}\u2069` })}
                </p>
                <a href={MAP_URL} target="_blank" rel="noopener noreferrer" className={`mt-6 inline-block text-md ${VISIT_LINK}`}>
                    {t('map')}
                </a>
            </div>
        );
    }

    const problem: ReactNode = (state === 'FAILED' || state === 'TOO_MANY') && (
        <div role="alert" className="rounded-xl bg-danger-25 p-4 text-md text-gray-900">
            <p>{t(state === 'FAILED' ? 'failed' : 'tooMany')}</p>
            <a href={whatsappUrl(written)} target="_blank" rel="noopener noreferrer" className={`mt-2 inline-flex min-h-11 items-center gap-2 ${VISIT_LINK}`}>
                <Icon name={IconComponentsEnum.whatsapp} size={ESize.sm} color="text-primary-500" />
                {t('sendWhatsapp')}
            </a>
        </div>
    );

    return (
        <form ref={formRef} onSubmit={send} noValidate className="flex flex-col gap-6">
            <div className="mb-1">
                <h3 className="ds-heading font-heading text-display-md text-gray-900">{t(kind === 'ROOM' ? 'kindROOM' : 'title')}</h3>
                <p className="mt-1 text-lg text-gray-600">{t('lead')}</p>
            </div>
            <Choices
                legend={t('kind')}
                name="visit-kind"
                value={kind}
                onChange={choose}
                options={[
                    { value: 'VISIT', text: t('kindVISIT') },
                    { value: 'ROOM', text: t('kindROOM') },
                ]}
            />
            <div className="grid grid-cols-1 gap-6 tablet:grid-cols-2">
                <Input
                    id="visit-name"
                    label={t('name')}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    maxLength={80}
                    required
                    error={errors.name}
                    hintText={errors.name ? t('nameMissing') : undefined}
                />
                <Input
                    id="visit-phone"
                    label={t('phone')}
                    type={EInputType.tel}
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    autoComplete="tel"
                    maxLength={40}
                    required
                    error={errors.phone}
                    hintText={errors.phone ? t('phoneWrong') : t('phoneHint')}
                />
            </div>
            <Choices
                legend={t('day')}
                name="visit-day"
                value={date}
                onChange={setDate}
                options={[...days.map((key) => ({ value: key, text: dayText(key) })), { value: '', text: t('dayUnknown') }]}
            />
            {moments.length > 0 && (
                <Choices<VisitMoment | ''>
                    legend={t('moment')}
                    name="visit-moment"
                    value={chosenMoment ?? ''}
                    onChange={setMoment}
                    options={moments.map((value) => ({ value, text: t(value) }))}
                />
            )}
            {kind === 'ROOM' && (
                <Input
                    id="visit-people"
                    label={t('people')}
                    type={EInputType.intNumber}
                    value={people}
                    onChange={(event) => setPeople(event.target.value)}
                    maxLength={3}
                    containerClassName="max-w-48"
                />
            )}
            <Input
                id="visit-message"
                label={t('message')}
                isTextArea
                rows={3}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={500}
            />
            {/* Never seen by people: only robots fill it, and what they send is dropped. */}
            <input
                type="text"
                name="website"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                className="hidden"
            />
            {problem}
            <div className="flex flex-col gap-3">
                <Button
                    id="visit-send"
                    htmlType="submit"
                    size={EButtonSize.large}
                    text={t(requestsOpen ? 'send' : 'sendWhatsapp')}
                    isLoading={state === 'SENDING'}
                    loadingText={t('sending')}
                    className={`w-full ${VISIT_SUBMIT}`}
                />
                <p className="text-sm text-gray-600">{t('privacy')}</p>
            </div>
        </form>
    );
}

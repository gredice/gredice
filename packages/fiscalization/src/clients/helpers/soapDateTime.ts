import { croatianTimeParts } from './croatianTime';

/**
 * Formats a moment for Fiskalizacija SOAP requests, in Croatian local time,
 * e.g., "29.07.2025T18:46:23"
 */
export function soapDateTime(date: Date): string {
    const { day, month, year, hour, minute, second } = croatianTimeParts(date);
    return `${day}.${month}.${year}T${hour}:${minute}:${second}`;
}

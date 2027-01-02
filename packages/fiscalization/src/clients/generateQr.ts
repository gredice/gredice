import { toDataURL } from 'qrcode';
import { croatianTimeParts } from './helpers/croatianTime';

export async function generateQr({
    date,
    totalAmount: amount,
    ...rest
}:
    | {
          jir: string;
          date: Date;
          totalAmount: number;
      }
    | {
          zki: string;
          date: Date;
          totalAmount: number;
      }) {
    // datv = GGGGMMDD_HHMM
    // izn = amount * 100 with no decimal point
    const { year, month, day, hour, minute } = croatianTimeParts(date);
    const datev = `${year}${month}${day}_${hour}${minute}`;
    const izn = (amount * 100).toFixed(0);
    return await toDataURL(
        'zki' in rest
            ? `https://porezna.gov.hr/rn/?zki=${rest.zki}&datv=${datev}&izn=${izn}`
            : `https://porezna.gov.hr/rn/?jir=${rest.jir}&datv=${datev}&izn=${izn}`,
        {
            margin: 2,
            width: 256,
        },
    );
}

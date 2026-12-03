const number = new Intl.NumberFormat("en-US");
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const day = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export const count = (value: number) => number.format(value);
export const usd = (value: number) => currency.format(value);
export const percent = (value: number | null) => value === null ? "—" : value.toFixed(2) + "%";
export const millis = (value: number | null) => value === null ? "—" : value.toFixed(1) + " ms";
export const shortDay = (value: string) => day.format(new Date(value));

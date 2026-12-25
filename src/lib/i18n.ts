import { en } from "./en";
import { ru } from "./ru";

type Localize<T> = T extends string ? string : { [K in keyof T]: Localize<T[K]> };
export type Translation = Localize<typeof en>;
export type Locale = keyof typeof translations;
export const translations = { en, ru };
export const routes = { en: "/", ru: "/ru/" } as const;

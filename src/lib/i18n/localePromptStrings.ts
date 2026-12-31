import { normalizeLocaleSlug } from "@/lib/i18n/locales";

export interface LocalePromptStrings {
  title: string;
  body: string;
  switchBtn: string;
  stayBtn: string;
  closeLabel: string;
}

const PROMPT_COPY: Record<
  string,
  {
    title: string;
    bodyBrowser: string;
    bodyHistory: string;
    switchBtn: string;
    stayBtn: string;
    closeLabel: string;
  }
> = {
  en: {
    title: "Switch language?",
    bodyBrowser: "Your browser prefers {target}. View this page in {target}?",
    bodyHistory: "You previously browsed in {target}. Switch back from {current}?",
    switchBtn: "Switch to {target}",
    stayBtn: "Stay in {current}",
    closeLabel: "Dismiss language suggestion",
  },
  es: {
    title: "¿Cambiar idioma?",
    bodyBrowser: "Tu navegador prefiere {target}. ¿Ver esta página en {target}?",
    bodyHistory: "Usaste {target} anteriormente. ¿Volver desde {current}?",
    switchBtn: "Cambiar a {target}",
    stayBtn: "Quedarse en {current}",
    closeLabel: "Cerrar sugerencia de idioma",
  },
  ko: {
    title: "언어를 변경할까요?",
    bodyBrowser: "브라우저 언어가 {target}로 설정되어 있습니다. {target}로 볼까요?",
    bodyHistory: "이전에 {target}로 이용하셨습니다. {current}에서 전환할까요?",
    switchBtn: "{target}로 전환",
    stayBtn: "{current} 유지",
    closeLabel: "언어 전환 안내 닫기",
  },
  pt: {
    title: "Mudar idioma?",
    bodyBrowser: "Seu navegador prefere {target}. Ver esta página em {target}?",
    bodyHistory: "Você navegou anteriormente em {target}. Voltar de {current}?",
    switchBtn: "Mudar para {target}",
    stayBtn: "Continuar em {current}",
    closeLabel: "Dispensar sugestão de idioma",
  },
  ja: {
    title: "言語を切り替えますか？",
    bodyBrowser: "ブラウザの優先言語は {target} です。{target} で表示しますか？",
    bodyHistory: "以前は {target} で閲覧していました。{current} から切り替えますか？",
    switchBtn: "{target} に切り替える",
    stayBtn: "{current} のままにする",
    closeLabel: "言語の提案を閉じる",
  },
  "zh-tw": {
    title: "要切換語言嗎？",
    bodyBrowser: "您的瀏覽器偏好 {target}。要以 {target} 檢視此頁面嗎？",
    bodyHistory: "您先前曾使用 {target} 瀏覽。要從 {current} 切換嗎？",
    switchBtn: "切換為 {target}",
    stayBtn: "維持 {current}",
    closeLabel: "關閉語言切換提示",
  },
  de: {
    title: "Sprache wechseln?",
    bodyBrowser: "Dein Browser bevorzugt {target}. Diese Seite auf {target} anzeigen?",
    bodyHistory: "Du hast zuvor {target} genutzt. Von {current} wechseln?",
    switchBtn: "Zu {target} wechseln",
    stayBtn: "Bei {current} bleiben",
    closeLabel: "Sprachhinweis schließen",
  },
};

function interpolate(template: string, target: string, current: string): string {
  return template.replace(/\{target\}/g, target).replace(/\{current\}/g, current);
}

export function getLocalePromptStrings(
  preferredLocale: string,
  preferredLabel: string,
  currentLabel: string,
  source: "history" | "browser",
): LocalePromptStrings {
  const slug = normalizeLocaleSlug(preferredLocale) ?? "en";
  const c = PROMPT_COPY[slug] ?? PROMPT_COPY.en!;
  return {
    title: c.title,
    body: interpolate(
      source === "history" ? c.bodyHistory : c.bodyBrowser,
      preferredLabel,
      currentLabel,
    ),
    switchBtn: interpolate(c.switchBtn, preferredLabel, currentLabel),
    stayBtn: interpolate(c.stayBtn, preferredLabel, currentLabel),
    closeLabel: c.closeLabel,
  };
}

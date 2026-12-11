import { DEFAULT_LOCALE, normalizeLocaleSlug } from "@/lib/i18n/locales";
import type { EntityFilter, RiskPreset, VerdictFilter } from "./spec";

export interface RiskFeedMessages {
  meta: {
    siteTitle: string;
    siteDescription: string;
    watchlistTitle: string;
    watchlistDescription: string;
  };
  nav: {
    riskFeed: string;
    screener: string;
    compare: string;
    watchlist: string;
  };
  home: {
    heading: string;
    subtitle: string;
  };
  presets: Record<
    RiskPreset,
    {
      label: string;
      shortDesc: string;
    }
  >;
  entities: Record<EntityFilter, string>;
  verdictFilters: Record<VerdictFilter, string>;
  filters: {
    searchPlaceholder: string;
    clearFilters: string;
    showingCount: string;
    loadMore: string;
    loading: string;
    emptyTitle: string;
    emptyBody: string;
  };
  columns: {
    ticker: string;
    filingDate: string;
    eventType: string;
    verdict: string;
    runway: string;
    dilution1y: string;
    liquidity: string;
    fcfTtm: string;
    action: string;
  };
  verdicts: {
    healthy: string;
    watch: string;
    high_risk: string;
    critical: string;
    excluded: string;
  };
  actions: {
    watch: string;
    watching: string;
    inspect: string;
    officialFiling: string;
    openDossier: string;
    remove: string;
    crossLinkTrades: string;
  };
  watchlist: {
    heading: string;
    subtitle: string;
    emptyTitle: string;
    emptyBody: string;
    browseFeed: string;
    countLabel: string;
    localOnlyNote: string;
  };
  dossier: {
    tabsLabel: string;
    tabDilutionFilings: string;
    tabAuditedFinancials: string;
    tabDcfValuation: string;
    dilutionSectionTitle: string;
    filingsSectionTitle: string;
    noDilutionFlags: string;
    noRecentFilings: string;
    financialsUnavailable: string;
    valuationUnavailable: string;
  };
  transition: {
    screenConsolidatedTitle: string;
    screenConsolidatedBody: string;
    dismiss: string;
  };
}

const EN: RiskFeedMessages = {
  meta: {
    siteTitle: "kkval.com | Pre-Trade Risk and Dilution Feed",
    siteDescription:
      "Live pre-trade risk feed tracking dilution filings, cash runway, share count changes, and net cash across U.S. equities.",
    watchlistTitle: "Watchlist | kkval.com",
    watchlistDescription:
      "Track cash runway, share dilution, and recent regulatory filings for your saved tickers in browser storage.",
  },
  nav: {
    riskFeed: "Risk Feed",
    screener: "Screener",
    compare: "Compare",
    watchlist: "Watchlist",
  },
  home: {
    heading: "Pre-Trade Risk and Dilution Feed",
    subtitle:
      "Check cash runway, share dilution, and recent financing filings before entering a position.",
  },
  presets: {
    dilution_filings: {
      label: "Dilution Filings",
      shortDesc: "Shelf registrations, ATM offerings, warrants, and reverse splits",
    },
    critical_runway: {
      label: "Critical Runway",
      shortDesc: "Cash-burning companies under 12 months of liquidity",
    },
    heavy_dilution: {
      label: "Heavy Dilution",
      shortDesc: "Highest 1-year share count expansion",
    },
    biotech_runway: {
      label: "Biotech Runway",
      shortDesc: "Healthcare and biotech issuers ranked by cash runway",
    },
    net_cash: {
      label: "Net Cash",
      shortDesc: "Positive free cash flow and cash exceeding total debt",
    },
    buybacks: {
      label: "Buybacks",
      shortDesc: "Issuers actively shrinking share count over 1 year",
    },
  },
  entities: {
    all: "All Issuers",
    operating: "Operating",
    biotech: "Biotech",
    foreign: "Foreign ADR",
    reit: "REIT",
    financial: "Financial",
    spac: "SPAC",
  },
  verdictFilters: {
    all: "All Verdicts",
    critical: "Critical",
    high_risk: "High Risk",
    watch: "Watch",
    healthy: "Healthy",
  },
  filters: {
    searchPlaceholder: "Filter ticker or company...",
    clearFilters: "Reset filters",
    showingCount: "Showing {shown} of {total}",
    loadMore: "Load more",
    loading: "Updating feed...",
    emptyTitle: "No matching companies or filings",
    emptyBody: "Adjust your preset, issuer class, verdict, or ticker filter.",
  },
  columns: {
    ticker: "Company",
    filingDate: "Filed",
    eventType: "Filing / Signal",
    verdict: "Verdict",
    runway: "Runway",
    dilution1y: "1Y Dilution",
    liquidity: "Liquidity",
    fcfTtm: "FCF TTM",
    action: "Watch",
  },
  verdicts: {
    healthy: "Healthy",
    watch: "Watch",
    high_risk: "High Risk",
    critical: "Critical",
    excluded: "Excluded",
  },
  actions: {
    watch: "Watch",
    watching: "Watching",
    inspect: "Inspect",
    officialFiling: "Filing",
    openDossier: "Dossier",
    remove: "Remove",
    crossLinkTrades: "Insider & Congress Trades",
  },
  watchlist: {
    heading: "Saved Risk Watchlist",
    subtitle:
      "Monitored companies persisted locally in your browser with live runway and dilution updates.",
    emptyTitle: "Your watchlist is empty",
    emptyBody:
      "Save any company from the risk feed or a stock dossier to monitor its runway and filings here.",
    browseFeed: "Open Risk Feed",
    countLabel: "{count} saved tickers",
    localOnlyNote: "Stored in browser localStorage. No account required.",
  },
  dossier: {
    tabsLabel: "Company analysis sections",
    tabDilutionFilings: "Dilution & Official Filings",
    tabAuditedFinancials: "Audited Financials & Provenance",
    tabDcfValuation: "DCF Valuation",
    dilutionSectionTitle: "Dilution and Capital Structure Signals",
    filingsSectionTitle: "Recent Official Filings",
    noDilutionFlags: "No active dilution warning flags recorded in the latest snapshot.",
    noRecentFilings: "No recent official filings cached for this issuer.",
    financialsUnavailable: "Standardized financial period history is not available for this ticker.",
    valuationUnavailable: "Automated cash-flow inputs are unavailable for this issuer.",
  },
  transition: {
    screenConsolidatedTitle: "Saved screeners now live in the Risk Feed",
    screenConsolidatedBody:
      "Pre-built risk screens have moved directly into the homepage Risk Feed tabs, while custom multi-factor filters remain available below.",
    dismiss: "Dismiss",
  },
};

const ES: RiskFeedMessages = {
  ...EN,
  meta: {
    siteTitle: "kkval.com | Riesgo Pre-Operativo y Dilución",
    siteDescription:
      "Flujo en vivo de riesgo financiero con presentaciones de dilución, liquidez de caja y variación de acciones en EE. UU.",
    watchlistTitle: "Seguimiento | kkval.com",
    watchlistDescription:
      "Monitorea la liquidez de caja, dilución accionaria y presentaciones recientes guardadas en tu navegador.",
  },
  nav: {
    riskFeed: "Riesgo",
    screener: "Filtro",
    compare: "Comparar",
    watchlist: "Seguimiento",
  },
  home: {
    heading: "Flujo de Riesgo y Dilución Pre-Operativo",
    subtitle:
      "Verifica liquidez de caja, dilución accionaria y financiamiento reciente antes de abrir una posición.",
  },
  presets: {
    dilution_filings: {
      label: "Dilución Reciente",
      shortDesc: "Emisiones ATM, registros shelf, warrants y splits inversos",
    },
    critical_runway: {
      label: "Caja Crítica",
      shortDesc: "Empresas con flujo negativo y menos de 12 meses de caja",
    },
    heavy_dilution: {
      label: "Alta Dilución",
      shortDesc: "Mayor expansión de acciones en circulación a 1 año",
    },
    biotech_runway: {
      label: "Biotec y Salud",
      shortDesc: "Emisores de salud y biotecnología ordenados por liquidez",
    },
    net_cash: {
      label: "Caja Neta",
      shortDesc: "Flujo libre positivo y efectivo superior a la deuda total",
    },
    buybacks: {
      label: "Recompras",
      shortDesc: "Empresas que redujeron acciones en circulación en el último año",
    },
  },
  entities: {
    all: "Todos los emisores",
    operating: "Operativas",
    biotech: "Biotec",
    foreign: "ADR Extranjero",
    reit: "REIT",
    financial: "Financieras",
    spac: "SPAC",
  },
  verdictFilters: {
    all: "Todos los diagnósticos",
    critical: "Crítico",
    high_risk: "Riesgo Alto",
    watch: "Vigilar",
    healthy: "Saludable",
  },
  filters: {
    searchPlaceholder: "Filtrar ticker o empresa...",
    clearFilters: "Restablecer",
    showingCount: "Mostrando {shown} de {total}",
    loadMore: "Cargar más",
    loading: "Actualizando...",
    emptyTitle: "Sin resultados coincidentes",
    emptyBody: "Ajusta el preset, clase de emisor, diagnóstico o búsqueda.",
  },
  columns: {
    ticker: "Empresa",
    filingDate: "Fecha",
    eventType: "Presentación / Señal",
    verdict: "Diagnóstico",
    runway: "Liquidez",
    dilution1y: "Dilución 1A",
    liquidity: "Caja Total",
    fcfTtm: "FCF 12M",
    action: "Seguir",
  },
  verdicts: {
    healthy: "Saludable",
    watch: "Vigilar",
    high_risk: "Riesgo Alto",
    critical: "Crítico",
    excluded: "Excluido",
  },
  actions: {
    watch: "Seguir",
    watching: "Siguiendo",
    inspect: "Ver",
    officialFiling: "Documento",
    openDossier: "Ficha",
    remove: "Quitar",
    crossLinkTrades: "Operaciones de Insiders y Congreso",
  },
  watchlist: {
    heading: "Lista de Seguimiento de Riesgo",
    subtitle: "Empresas guardadas localmente en tu navegador con métricas actualizadas.",
    emptyTitle: "Tu lista está vacía",
    emptyBody: "Guarda cualquier empresa desde el flujo o su ficha para monitorearla aquí.",
    browseFeed: "Ir al Flujo de Riesgo",
    countLabel: "{count} tickers guardados",
    localOnlyNote: "Guardado en localStorage del navegador. Sin registro.",
  },
  dossier: {
    ...EN.dossier,
    tabsLabel: "Secciones de análisis",
    tabDilutionFilings: "Dilución y Documentos",
    tabAuditedFinancials: "Estados Financieros y Origen",
    tabDcfValuation: "Valoración DCF",
    dilutionSectionTitle: "Señales de Dilución y Estructura de Capital",
    filingsSectionTitle: "Documentos Oficiales Recientes",
    noDilutionFlags: "Sin alertas activas de dilución en la última evaluación.",
    noRecentFilings: "Sin documentos oficiales recientes disponibles.",
  },
  transition: {
    screenConsolidatedTitle: "Los filtros predefinidos ahora están en el Flujo de Riesgo",
    screenConsolidatedBody:
      "Las vistas de riesgo por categoría se integraron en la portada. El filtro personalizado multi-factor sigue disponible abajo.",
    dismiss: "Cerrar",
  },
};

const KO: RiskFeedMessages = {
  ...EN,
  meta: {
    siteTitle: "kkval.com | 매수 전 유상증자 및 현금고갈 리스크 피드",
    siteDescription:
      "미국 상장사의 유상증자 공시, 현금 런웨이, 주식수 희석 및 순현금 상태를 실시간으로 확인하세요.",
    watchlistTitle: "관심 종목 | kkval.com",
    watchlistDescription:
      "저장한 종목의 현금 런웨이, 희석률 및 최신 규제 공시를 브라우저에서 바로 추적하세요.",
  },
  nav: {
    riskFeed: "리스크 피드",
    screener: "스크리너",
    compare: "비교",
    watchlist: "관심 종목",
  },
  home: {
    heading: "매수 전 리스크 및 희석 공시 피드",
    subtitle:
      "포지션 진입 전 현금 런웨이, 주식 희석률, 자금조달 공시를 한눈에 점검하세요.",
  },
  presets: {
    dilution_filings: {
      label: "희석 공시",
      shortDesc: "일괄신고서, ATM 유상증자, 워런트 및 액면병합 공시",
    },
    critical_runway: {
      label: "위험 런웨이",
      shortDesc: "현금 소진 중이며 보유 현금이 12개월 미만인 기업",
    },
    heavy_dilution: {
      label: "고희석 종목",
      shortDesc: "최근 1년 발행주식수 증가율 상위 기업",
    },
    biotech_runway: {
      label: "바이오 런웨이",
      shortDesc: "헬스케어 및 바이오 기업의 현금 여력 순위",
    },
    net_cash: {
      label: "순현금 우량",
      shortDesc: "잉여현금흐름이 플러스이며 현금이 총부채를 초과하는 기업",
    },
    buybacks: {
      label: "자사주 소각",
      shortDesc: "최근 1년간 유통주식수가 감소한 기업",
    },
  },
  entities: {
    all: "전체 기업군",
    operating: "일반 기업",
    biotech: "바이오",
    foreign: "해외 ADR",
    reit: "리츠",
    financial: "금융",
    spac: "SPAC",
  },
  verdictFilters: {
    all: "전체 판정",
    critical: "위험",
    high_risk: "고위험",
    watch: "주의",
    healthy: "양호",
  },
  filters: {
    searchPlaceholder: "티커 또는 기업명 검색...",
    clearFilters: "필터 초기화",
    showingCount: "{total}개 중 {shown}개 표시",
    loadMore: "더 보기",
    loading: "불러오는 중...",
    emptyTitle: "일치하는 기업이 없습니다",
    emptyBody: "프리셋, 기업 유형, 판정 또는 검색어를 조정해 보세요.",
  },
  columns: {
    ticker: "기업",
    filingDate: "공시일",
    eventType: "공시 / 신호",
    verdict: "판정",
    runway: "런웨이",
    dilution1y: "1년 희석률",
    liquidity: "보유 유동성",
    fcfTtm: "FCF TTM",
    action: "저장",
  },
  verdicts: {
    healthy: "양호",
    watch: "주의",
    high_risk: "고위험",
    critical: "위험",
    excluded: "제외",
  },
  actions: {
    watch: "저장",
    watching: "저장됨",
    inspect: "상세",
    officialFiling: "공시원문",
    openDossier: "리포트",
    remove: "삭제",
    crossLinkTrades: "내부자 및 의회 거래",
  },
  watchlist: {
    heading: "저장된 리스크 관심 종목",
    subtitle: "브라우저에 로컬 저장된 종목의 최신 런웨이와 희석 현황입니다.",
    emptyTitle: "관심 종목이 비어 있습니다",
    emptyBody: "리스크 피드나 종목 상세 페이지에서 관심 종목을 추가해 보세요.",
    browseFeed: "리스크 피드 열기",
    countLabel: "{count}개 종목 저장됨",
    localOnlyNote: "브라우저 localStorage에 저장되며 로그인이 필요하지 않습니다.",
  },
  dossier: {
    ...EN.dossier,
    tabsLabel: "기업 분석 섹션",
    tabDilutionFilings: "희석 및 공식 공시",
    tabAuditedFinancials: "재무제표 및 출처",
    tabDcfValuation: "DCF 가치평가",
    dilutionSectionTitle: "희석 및 자본 구조 신호",
    filingsSectionTitle: "최신 공식 공시",
    noDilutionFlags: "최신 스냅샷 기준 활성 희석 경고가 없습니다.",
    noRecentFilings: "표시할 최신 공식 공시가 없습니다.",
  },
  transition: {
    screenConsolidatedTitle: "기본 스크리너가 리스크 피드로 통합되었습니다",
    screenConsolidatedBody:
      "주요 리스크 스크리너는 메인 리스크 피드 탭으로 이동했으며, 아래에서 다중 조건 맞춤 필터를 계속 사용할 수 있습니다.",
    dismiss: "닫기",
  },
};

const PT: RiskFeedMessages = {
  ...EN,
  meta: {
    siteTitle: "kkval.com | Feed de Risco e Diluição Pré-Trade",
    siteDescription:
      "Feed em tempo real de risco financeiro com registros de diluição, caixa operacional e variação de ações nos EUA.",
    watchlistTitle: "Lista de Observação | kkval.com",
    watchlistDescription:
      "Acompanhe fôlego de caixa, diluição acionária e registros recentes salvos no navegador.",
  },
  nav: {
    riskFeed: "Risco",
    screener: "Filtro",
    compare: "Comparar",
    watchlist: "Observação",
  },
  home: {
    heading: "Feed de Risco e Diluição Pré-Trade",
    subtitle:
      "Verifique liquidez de caixa, diluição de ações e financiamentos recentes antes de operar.",
  },
  presets: {
    dilution_filings: {
      label: "Diluição Recente",
      shortDesc: "Ofertas ATM, registros shelf, bônus de subscrição e grupamentos",
    },
    critical_runway: {
      label: "Caixa Crítico",
      shortDesc: "Empresas queimando caixa com menos de 12 meses de reserva",
    },
    heavy_dilution: {
      label: "Alta Diluição",
      shortDesc: "Maior expansão na contagem de ações em 1 ano",
    },
    biotech_runway: {
      label: "Caixa Biotech",
      shortDesc: "Empresas de saúde e biotecnologia ordenadas por fôlego de caixa",
    },
    net_cash: {
      label: "Caixa Líquido",
      shortDesc: "Fluxo de caixa livre positivo e caixa acima da dívida total",
    },
    buybacks: {
      label: "Recompras",
      shortDesc: "Emissores reduzindo ativamente a contagem de ações em 1 ano",
    },
  },
  actions: {
    ...EN.actions,
    watch: "Salvar",
    watching: "Salvo",
    crossLinkTrades: "Operações de Insiders e Congresso",
  },
  transition: {
    screenConsolidatedTitle: "Filtros prontos agora estão no Feed de Risco",
    screenConsolidatedBody:
      "Os filtros temáticos foram integrados ao Feed de Risco na página inicial. O filtro customizado continua disponível abaixo.",
    dismiss: "Fechar",
  },
};

const JA: RiskFeedMessages = {
  ...EN,
  meta: {
    siteTitle: "kkval.com | 取引前リスク・希薄化フィード",
    siteDescription:
      "米国株の希薄化開示、資金ランウェイ、発行済株式数の変化、ネットキャッシュをリアルタイムで追跡します。",
    watchlistTitle: "ウォッチリスト | kkval.com",
    watchlistDescription:
      "ブラウザに保存した銘柄のキャッシュランウェイ、希薄化、最新開示を追跡します。",
  },
  nav: {
    riskFeed: "リスクフィード",
    screener: "スクリーナー",
    compare: "比較",
    watchlist: "ウォッチリスト",
  },
  home: {
    heading: "取引前リスク・希薄化フィード",
    subtitle:
      "エントリー前に資金ランウェイ、株式希薄化、最近の資金調達開示を確認できます。",
  },
  presets: {
    dilution_filings: {
      label: "希薄化開示",
      shortDesc: "シェルフ登録、ATM増資、ワラント、株式併合の開示",
    },
    critical_runway: {
      label: "危機的ランウェイ",
      shortDesc: "現金消費中で手元資金が12か月未満の企業",
    },
    heavy_dilution: {
      label: "高希薄化",
      shortDesc: "直近1年間の株式数増加率が大きい企業",
    },
    biotech_runway: {
      label: "バイオ・資金余力",
      shortDesc: "ヘルスケア・バイオ企業のキャッシュランウェイ順",
    },
    net_cash: {
      label: "ネットキャッシュ",
      shortDesc: "フリーキャッシュフローが黒字で現金が総負債を上回る企業",
    },
    buybacks: {
      label: "自社株買い",
      shortDesc: "過去1年間で発行済株式数を減少させた企業",
    },
  },
  actions: {
    ...EN.actions,
    watch: "登録",
    watching: "登録済",
    crossLinkTrades: "インサイダー・議会取引",
  },
  transition: {
    screenConsolidatedTitle: "プリセット画面はリスクフィードへ統合されました",
    screenConsolidatedBody:
      "主要リスク条件はトップページのリスクフィードへ統合されました。詳細カスタムフィルターは以下で引き続き利用できます。",
    dismiss: "閉じる",
  },
};

const ZH_TW: RiskFeedMessages = {
  ...EN,
  meta: {
    siteTitle: "kkval.com | 交易前風險與稀釋動態",
    siteDescription:
      "即時追蹤美國上市公司的股權稀釋申報、現金跑道、股數變化與淨現金狀況。",
    watchlistTitle: "追蹤清單 | kkval.com",
    watchlistDescription:
      "在瀏覽器本地端追蹤已儲存標的的現金跑道、股權稀釋與最新官方申報。",
  },
  nav: {
    riskFeed: "風險動態",
    screener: "篩選器",
    compare: "比較",
    watchlist: "追蹤清單",
  },
  home: {
    heading: "交易前風險與股權稀釋動態",
    subtitle: "進場前先檢查現金跑道、股數稀釋率與近期募資申報。",
  },
  presets: {
    dilution_filings: {
      label: "稀釋申報",
      shortDesc: "儲架註冊、ATM 增資、認股權證與反分割申報",
    },
    critical_runway: {
      label: "危急現金跑道",
      shortDesc: "現金消耗中且現金支應期低於 12 個月的公司",
    },
    heavy_dilution: {
      label: "高度稀釋",
      shortDesc: "近一年流通股數增幅最高標的",
    },
    biotech_runway: {
      label: "生技現金跑道",
      shortDesc: "依現金跑道排序的醫療與生技發行人",
    },
    net_cash: {
      label: "淨現金優勢",
      shortDesc: "自由現金流為正且現金高於總負債之企業",
    },
    buybacks: {
      label: "庫藏股回購",
      shortDesc: "近一年持續縮減流通股數的公司",
    },
  },
  actions: {
    ...EN.actions,
    watch: "追蹤",
    watching: "追蹤中",
    crossLinkTrades: "內部人與國會交易",
  },
  transition: {
    screenConsolidatedTitle: "預設篩選已整合至風險動態",
    screenConsolidatedBody:
      "預設風險視圖已移至首頁風險動態標籤，自訂多條件篩選器仍保留於下方。",
    dismiss: "關閉",
  },
};

const DE: RiskFeedMessages = {
  ...EN,
  meta: {
    siteTitle: "kkval.com | Pre-Trade Risiko- und Verwässerungsfeed",
    siteDescription:
      "Live-Risikofeed zu Verwässerungsmitteilungen, Cash-Reichweite, Aktienanzahl und Nettoliquidität von US-Aktien.",
    watchlistTitle: "Beobachtungsliste | kkval.com",
    watchlistDescription:
      "Verfolgen Sie Cash-Reichweite, Verwässerung und aktuelle Meldungen Ihrer gespeicherten Ticker lokal im Browser.",
  },
  nav: {
    riskFeed: "Risikofeed",
    screener: "Screener",
    compare: "Vergleich",
    watchlist: "Merkliste",
  },
  home: {
    heading: "Pre-Trade Risiko- und Verwässerungsfeed",
    subtitle:
      "Prüfen Sie Cash-Reichweite, Aktienverwässerung und aktuelle Finanzierungsmeldungen vor dem Einstieg.",
  },
  presets: {
    dilution_filings: {
      label: "Verwässerung",
      shortDesc: "Shelf-Registrierungen, ATM-Programme, Warrants und Reverse Splits",
    },
    critical_runway: {
      label: "Kritische Reichweite",
      shortDesc: "Cash-verbrennende Unternehmen unter 12 Monaten Liquidität",
    },
    heavy_dilution: {
      label: "Starke Verwässerung",
      shortDesc: "Höchster Anstieg der Aktienanzahl über 1 Jahr",
    },
    biotech_runway: {
      label: "Biotech-Reichweite",
      shortDesc: "Healthcare- und Biotech-Emittenten nach Cash-Reichweite",
    },
    net_cash: {
      label: "Netto-Cash",
      shortDesc: "Positiver Free Cashflow und Cash über Gesamtverschuldung",
    },
    buybacks: {
      label: "Rückkäufe",
      shortDesc: "Emittenten mit sinkender Aktienanzahl über 1 Jahr",
    },
  },
  actions: {
    ...EN.actions,
    watch: "Merken",
    watching: "Gemerkt",
    crossLinkTrades: "Insider- und Kongress-Trades",
  },
  transition: {
    screenConsolidatedTitle: "Vorab-Screener leben jetzt im Risikofeed",
    screenConsolidatedBody:
      "Die vordefinierten Risikoansichten wurden direkt in die Startseite integriert. Der eigene Multi-Faktor-Screener bleibt unten verfügbar.",
    dismiss: "Ausblenden",
  },
};

const BY_LOCALE: Record<string, RiskFeedMessages> = {
  en: EN,
  es: ES,
  ko: KO,
  pt: PT,
  ja: JA,
  "zh-tw": ZH_TW,
  de: DE,
};

export function getRiskFeedMessages(locale?: string | null): RiskFeedMessages {
  const normalized = normalizeLocaleSlug(locale) ?? DEFAULT_LOCALE;
  return BY_LOCALE[normalized] ?? EN;
}

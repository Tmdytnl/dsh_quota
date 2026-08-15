// dsh-deepseek-quota — browser half (redesigned UI).
//
// A small, quiet DeepSeek balance capsule pinned to the bottom-right corner of
// the dsh web GUI (registered into the frame-wide `shell.overlay` slot).
//
// Design: white / pale-blue light widget. Collapsed by default it shows only
// the balance and the current-session cost; clicking the card (or the chevron)
// smoothly extends the card downward to reveal the details (session cost,
// today's consumption, granted / topped-up balances) and the refresh button.
// A faint official DeepSeek whale glyph and layered wave curves provide the
// brand texture — deliberately low-contrast so the numbers stay the focal
// point.
//
// Business logic is untouched: the same routes (`/api/deepseek-balance`,
// `/api/deepseek-session-cost`) and the same polling cadence (60 s balance,
// 5 s session cost) drive the UI.

window.__ModuleLoader__.load({
	id: "dsh-deepseek-quota",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let jsxRuntime = require("react/jsx-runtime");
		const { useState, useEffect, useCallback, useRef } = react;
		const { jsx, jsxs, Fragment } = jsxRuntime;

		// ---- palette (fixed light: white + pale blue + a touch of green) ----
		const C = {
			inkStrong: "#17233C", // balance, main number (deep blue-black)
			ink: "#34445F",       // titles / detail amounts (deep gray-blue)
			inkSoft: "#68758C",   // field names (mid gray-blue)
			inkFaint: "#98A3B5",  // updated-at / hints (pale gray-blue)
			blue: "#4D8DFF",      // single blue accent (whale / chevron)
			waveDeep: "#DCEEFF",  // deeper wave layer
			waveLight: "#EAF4FF", // lighter wave layer
			bgTint: "#F7FAFF",    // very light blue background
			bgEnd: "#F2F8FF",     // gradient end (barely blue)
			line: "#E6ECF4",      // card border
			lineHover: "#D7E3F1", // border on hover
			green: "#20BF6B",     // online dot
			greenBg: "#E9F9F0",   // "可用" chip background
			greenText: "#179A57", // "可用" chip text
			danger: "#FF6B5E",    // error dot / unavailable chip
			dangerBg: "#FDECEA",
			white: "#FFFFFF"
		};

		const POLL_MS = 60 * 1000;
		const BALANCE_PATH = "/api/deepseek-balance";

		// ---- keyframes ------------------------------------------------------
		// Injected once. (The previous build referenced an undefined
		// `dsh-quota-spin`, so the refresh spin never actually animated.)
		function ensureKeyframes() {
			if (typeof document === "undefined" || document.getElementById("dsh-quota-keyframes")) return;
			const style = document.createElement("style");
			style.id = "dsh-quota-keyframes";
			style.textContent =
				"@keyframes dsh-quota-spin{to{transform:rotate(360deg)}}" +
				"@keyframes dsh-quota-num-in{from{opacity:.25}to{opacity:1}}";
			(document.head || document.documentElement).appendChild(style);
		}
		ensureKeyframes();

		// ---- small helpers ---------------------------------------------------
		function currencySymbol(code) {
			switch (code) {
				case "CNY": return "¥";
				case "USD": return "$";
				case "EUR": return "€";
				case "JPY": return "¥";
				case "HKD": return "HK$";
				default: return code ? `${code} ` : "";
			}
		}

		function formatBalance(value, currency) {
			const symbol = currencySymbol(currency);
			return `${symbol}${String(value)}`;
		}

		// 费用展示：按量级选择小数位，避免 ¥0.000000… 长尾（参考 dsh-web-billing）。
		function formatCost(value, currency) {
			const symbol = currencySymbol(currency);
			if (!Number.isFinite(value) || value <= 0) return `${symbol}0`;
			if (value >= 100) return `${symbol}${value.toFixed(0)}`;
			if (value >= 1) return `${symbol}${value.toFixed(2)}`;
			if (value >= 0.01) return `${symbol}${value.toFixed(3)}`;
			return `${symbol}${value.toPrecision(2)}`;
		}

		// 千分位格式化 token 数。
		function formatTokens(value) {
			return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
		}

		// 单价展示（¥/M，CNY 计价）。
		function formatRate(rate) {
			const n = rate >= 1 ? rate.toFixed(2) : rate.toFixed(3);
			return `¥${n}/M`;
		}

		function formatTime(date) {
			const hh = String(date.getHours()).padStart(2, "0");
			const mm = String(date.getMinutes()).padStart(2, "0");
			const ss = String(date.getSeconds()).padStart(2, "0");
			return `${hh}:${mm}:${ss}`;
		}

		async function fetchBalance() {
			const res = await fetch(BALANCE_PATH, { cache: "no-store" });
			let body = null;
			try {
				body = await res.json();
			} catch {}
			if (!res.ok) {
				const message =
					body && typeof body.message === "string"
						? body.message
						: `请求失败（HTTP ${res.status}）`;
				const error = new Error(message);
				error.code = body && typeof body.error === "string" ? body.error : `http-${res.status}`;
				throw error;
			}
			// New host shape: { ok, balance, todayConsumed }. Older host:
			// the raw provider payload verbatim. Accept both.
			const payload = body && typeof body === "object" && body.balance ? body.balance : body;
			const todayConsumed =
				body && typeof body === "object" && typeof body.todayConsumed === "number"
					? body.todayConsumed
					: null;
			const todayConsumedSource =
				body && typeof body === "object" && typeof body.todayConsumedSource === "string"
					? body.todayConsumedSource
					: "estimate";
			return { payload, todayConsumed, todayConsumedSource };
		}

		// ---- brand art --------------------------------------------------------
		// Official DSH / DeepSeek whale glyph, cropped from the brand wordmark
		// (`dsh-client-ui-primitives` → BrandWordmark → `dsh-wordmark-whale-clip`).
		// Reused here as faint background texture — never the UI focus.
		const WHALE_PATH = "M23.0584 4.95203C22.8129 4.83203 22.7074 5.06103 22.5639 5.17704C22.5149 5.21454 22.4734 5.26354 22.4319 5.30854C22.0734 5.69155 21.6543 5.94306 21.1073 5.91306C20.3073 5.86806 19.6243 6.11957 19.0203 6.73158C18.8918 5.97706 18.4652 5.52655 17.8162 5.23754C17.4767 5.08753 17.1332 4.93703 16.8952 4.61052C16.7292 4.37801 16.6837 4.11901 16.6007 3.8635C16.5477 3.70949 16.4952 3.55199 16.3177 3.52549C16.1252 3.49549 16.0497 3.65699 15.9742 3.792C15.6722 4.34401 15.5552 4.95203 15.5667 5.56805C15.5932 6.95359 16.1782 8.05712 17.3407 8.84215C17.4727 8.93215 17.5067 9.02215 17.4652 9.15366C17.3857 9.42416 17.2917 9.68667 17.2087 9.95718C17.1557 10.1297 17.0767 10.1677 16.8917 10.0922C16.2537 9.82568 15.7027 9.43117 15.2156 8.95465C14.3891 8.15513 13.6416 7.2726 12.7096 6.58158C12.4906 6.42007 12.2716 6.27007 12.045 6.12707C11.094 5.20354 12.1696 4.44502 12.4186 4.35501C12.6791 4.26101 12.5091 3.938 11.6675 3.942C10.826 3.9455 10.056 4.22751 9.07446 4.60302C8.93096 4.65952 8.77995 4.70052 8.62545 4.73452C7.73492 4.56552 6.80989 4.52802 5.84386 4.63702C4.02481 4.83953 2.57177 5.69955 1.50373 7.1676C0.220694 8.93215 -0.0813148 10.9372 0.288196 13.0283C0.676708 15.2323 1.80174 17.0569 3.53029 18.4834C5.32285 19.9625 7.38741 20.6875 9.74298 20.5485C11.1735 20.466 12.7661 20.2745 14.5626 18.7539C15.0156 18.9795 15.4912 19.0695 16.2797 19.137C16.8872 19.1935 17.4722 19.107 17.9252 19.013C18.6347 18.8629 18.5857 18.2059 18.3292 18.0854C16.2497 17.1169 16.7062 17.5109 16.2912 17.1919C17.3477 15.9419 18.9618 13.7198 19.4598 10.6942C19.5088 10.3602 19.5713 9.88968 19.5638 9.61917C19.5598 9.45417 19.5978 9.39016 19.7863 9.37116C20.3073 9.31116 20.8128 9.16866 21.2773 8.91315C22.6249 8.17713 23.1684 6.96809 23.2964 5.51905C23.3154 5.29754 23.2924 5.06853 23.0584 4.95203ZM11.3165 17.9954C9.30097 16.4109 8.32344 15.8894 7.91992 15.9119C7.54241 15.9344 7.61042 16.3664 7.69342 16.6479C7.78042 16.9259 7.89342 17.1174 8.05193 17.3614C8.16143 17.5229 8.23694 17.7629 7.94243 17.9434C7.29341 18.3449 6.16487 17.8084 6.11187 17.7819C4.79833 17.0084 3.7003 15.9874 2.92628 14.5908C2.17875 13.2468 1.74474 11.8047 1.67324 10.2657C1.65424 9.89418 1.76374 9.76267 2.13375 9.69517C2.62077 9.60517 3.12278 9.58617 3.6093 9.65767C5.66636 9.95818 7.41741 10.8777 8.88545 12.3348C9.72348 13.1643 10.3575 14.1558 11.0105 15.1243C11.705 16.1529 12.4521 17.1329 13.4036 17.9364C13.7396 18.2179 14.0076 18.4319 14.2641 18.5899C13.4906 18.6764 12.1996 18.6949 11.3165 17.9964V17.9954ZM12.2826 11.7817C12.2826 11.6167 12.4146 11.4852 12.5806 11.4852C12.6181 11.4852 12.6521 11.4927 12.6826 11.5037C12.7241 11.5187 12.7621 11.5412 12.7921 11.5752C12.8451 11.6277 12.8751 11.7027 12.8751 11.7817C12.8751 11.9467 12.7431 12.0782 12.5771 12.0782C12.4111 12.0782 12.2826 11.9467 12.2826 11.7817ZM15.2831 13.3208C15.0906 13.3998 14.8981 13.4673 14.7131 13.4748C14.4261 13.4898 14.1131 13.3733 13.9431 13.2308C13.6791 13.0093 13.4901 12.8853 13.4111 12.4988C13.3771 12.3338 13.3961 12.0782 13.4261 11.9317C13.4941 11.6162 13.4186 11.4137 13.1961 11.2297C13.0151 11.0797 12.7846 11.0382 12.5316 11.0382C12.4371 11.0382 12.3506 10.9967 12.2861 10.9632C12.1806 10.9107 12.0936 10.7792 12.1766 10.6177C12.2031 10.5652 12.3316 10.4377 12.3616 10.4152C12.7051 10.2197 13.1011 10.2837 13.4676 10.4302C13.8071 10.5692 14.0641 10.8242 14.4336 11.1847C14.8111 11.6202 14.8791 11.7402 15.0941 12.0672C15.2641 12.3228 15.4186 12.5853 15.5247 12.8858C15.5887 13.0733 15.5057 13.2268 15.2831 13.3208Z";

		function Whale({ width, opacity, style }) {
			return jsx("svg", {
				viewBox: "-0.1 3.4 23.6 17.4",
				width,
				height: Math.round((width * 17.4) / 23.6 * 100) / 100,
				fill: "currentColor",
				"aria-hidden": true,
				style: { color: C.blue, opacity, pointerEvents: "none", ...style },
				children: jsx("path", { d: WHALE_PATH })
			});
		}

		// Wave band: two soft layered wave curves filling the bottom of the
		// collapsed card; on expand it becomes the divider under the balance,
		// growing taller with the whale riding it.
		function WaveBand({ open }) {
			const backWave = jsx("svg", {
				viewBox: "0 0 264 44",
				preserveAspectRatio: "none",
				style: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
				children: jsx("path", {
					d: "M0 30 C22 22 44 22 66 28 C88 34 110 34 132 28 C154 22 176 22 198 28 C220 34 242 34 264 28 L264 44 L0 44 Z",
					fill: C.waveDeep,
					opacity: 0.5
				})
			});
			const frontWave = jsx("svg", {
				viewBox: "0 0 264 44",
				preserveAspectRatio: "none",
				style: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
				children: jsx("path", {
					d: "M0 34 C22 28 44 28 66 32 C88 36 110 36 132 32 C154 28 176 28 198 32 C220 36 242 36 264 32 L264 44 L0 44 Z",
					fill: C.waveLight,
					opacity: 0.85
				})
			});
			return jsxs("div", {
				style: {
					position: "relative",
					flex: "none",
					height: open ? 44 : 18,
					margin: "0 -14px",
					overflow: "hidden",
					borderRadius: "0 0 20px 20px",
					pointerEvents: "none",
					transition: "height 220ms cubic-bezier(.4,0,.2,1)"
				},
				children: [
					backWave,
					frontWave,
					jsx(Whale, {
						width: open ? 40 : 24,
						opacity: open ? 0.36 : 0.3,
						style: { position: "absolute", right: 8, bottom: 0 }
					})
				]
			});
		}

		// ---- tiny linear icons ----------------------------------------------
		function iconSvg(children) {
			return jsx("svg", {
				width: 14,
				height: 14,
				viewBox: "0 0 16 16",
				fill: "none",
				stroke: "currentColor",
				strokeWidth: 1.4,
				strokeLinecap: "round",
				strokeLinejoin: "round",
				"aria-hidden": true,
				children
			});
		}
		const iconChat = iconSvg(jsx("path", { d: "M3 3.2h10a.8.8 0 0 1 .8.8v5.6a.8.8 0 0 1-.8.8H8.2L5 12.9v-2.5H3a.8.8 0 0 1-.8-.8V4a.8.8 0 0 1 .8-.8Z" }));
		const iconChart = iconSvg(jsxs(Fragment, { children: [
			jsx("path", { d: "M2.5 13.5h11" }),
			jsx("path", { d: "M4.5 11.2V8.6" }),
			jsx("path", { d: "M8 11.2V4.8" }),
			jsx("path", { d: "M11.5 11.2V6.6" })
		] }));
		const iconGift = iconSvg(jsxs(Fragment, { children: [
			jsx("path", { d: "M3.5 7.2h9v4.6a1.3 1.3 0 0 1-1.3 1.3H4.8a1.3 1.3 0 0 1-1.3-1.3V7.2Z" }),
			jsx("path", { d: "M8 7.2v6" }),
			jsx("path", { d: "M8 5.4C7 4.5 4.9 4.7 4.9 6s1.9 1.2 3.1 1.1c1.2.1 3.1.2 3.1-1.1S9 4.5 8 5.4Z" })
		] }));
		const iconWallet = iconSvg(jsxs(Fragment, { children: [
			jsx("path", { d: "M3.2 5.2a1.2 1.2 0 0 1 1.2-1.2h7.2a1.2 1.2 0 0 1 1.2 1.2v.6" }),
			jsx("path", { d: "M3.2 5.2v5.8a1.2 1.2 0 0 0 1.2 1.2h7.2a1.2 1.2 0 0 0 1.2-1.2V6H6.2" }),
			jsx("circle", { cx: "10.4", cy: "8.8", r: ".9", fill: "currentColor", stroke: "none" })
		] }));
		const chevronSvg = jsx("svg", {
			width: 12,
			height: 12,
			viewBox: "0 0 16 16",
			fill: "none",
			children: jsx("path", { d: "M4 6l4 4 4-4", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" })
		});
		const refreshIcon = (spinning) => jsx("svg", {
			width: 13,
			height: 13,
			viewBox: "0 0 16 16",
			fill: "none",
			style: spinning ? { animation: "dsh-quota-spin 0.8s linear infinite" } : void 0,
			children: jsx("path", {
				d: "M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 1.5v3h-3",
				stroke: "currentColor",
				strokeWidth: 1.5,
				strokeLinecap: "round",
				strokeLinejoin: "round"
			})
		});
		const infoSvg = jsx("svg", {
			width: 13,
			height: 13,
			viewBox: "0 0 16 16",
			fill: "none",
			children: jsxs(Fragment, { children: [
				jsx("circle", { cx: 8, cy: 8, r: 6.5, stroke: "currentColor", strokeWidth: 1.3 }),
				jsx("path", { d: "M8 5v3.6", stroke: "currentColor", strokeWidth: 1.4, strokeLinecap: "round" }),
				jsx("circle", { cx: 8, cy: 11.2, r: 0.9, fill: "currentColor" })
			] })
		});

		// ---- the widget ------------------------------------------------------
		function DeepSeekQuotaBadge(props) {
			const useSessions = props.useSessions;
			const [data, setData] = useState(null);
			const [phase, setPhase] = useState("loading"); // loading | ready | error
			const [message, setMessage] = useState("");
			const [updatedAt, setUpdatedAt] = useState(null);
			const [spinning, setSpinning] = useState(false);
			const [conversation, setConversation] = useState(null); // 会话费用接口的完整返回（含 breakdown）
			const [tipOpen, setTipOpen] = useState(false);
			const [open, setOpen] = useState(false);
			const [hovered, setHovered] = useState(false);
			// 窗口（webview）尺寸：shell.overlay 层铺满整个窗口，窗口缩小时卡片
			// 必须等比缩小，否则会遮挡 dsh 正文。
			const [viewport, setViewport] = useState(() => ({
				w: typeof window !== "undefined" ? window.innerWidth : 1280,
				h: typeof window !== "undefined" ? window.innerHeight : 800
			}));
			const mounted = useRef(true);

			// 当前会话 id（SessionListState.current，由框架标准属性注入）。
			const currentSessionId = typeof useSessions === "function" ? useSessions((s) => s.current) : void 0;

			// 轮询当前对话费用（宿主按会话日志回放计价，5s 一次，本地路由开销可忽略）。
			useEffect(() => {
				if (currentSessionId === void 0) {
					setConversation(null);
					return;
				}
				let cancelled = false;
				const loadCost = async () => {
					try {
						const res = await fetch(`/api/deepseek-session-cost?sessionId=${encodeURIComponent(currentSessionId)}`, { cache: "no-store" });
						const body = await res.json();
						if (cancelled || body === null || typeof body !== "object" || body.ok !== true) return;
						setConversation(body);
					} catch {}
				};
				loadCost();
				const timer = setInterval(loadCost, 5000);
				return () => {
					cancelled = true;
					clearInterval(timer);
				};
			}, [currentSessionId]);

			const load = useCallback(async () => {
				setSpinning(true);
				try {
					const result = await fetchBalance();
					if (!mounted.current) return;
					setData(result);
					setPhase("ready");
					setMessage("");
					setUpdatedAt(new Date());
				} catch (error) {
					if (!mounted.current) return;
					// 保留上一次有效数据，仅把状态点转红。
					setPhase("error");
					setMessage(error instanceof Error ? error.message : String(error));
				} finally {
					if (mounted.current) setSpinning(false);
				}
			}, []);

			useEffect(() => {
				mounted.current = true;
				load();
				const timer = setInterval(load, POLL_MS);
				return () => {
					mounted.current = false;
					clearInterval(timer);
				};
			}, [load]);

			// 实时布局感知（拖动窗口时近乎实时重算形态）：
			// - window resize + visualViewport.resize（桌面 WebView 双保险），
			//   requestAnimationFrame 节流，每帧最多重算一次；
			// - ResizeObserver 观察根元素 / 内容根容器(#root) / 输入卡片，
			//   真实尺寸变化即触发；
			// - 形态判定在渲染时直读当前布局实时重算，事件只负责触发重渲染。
			// 5s 轮询仅作为异常兜底，不承担正常响应。
			useEffect(() => {
				let raf = 0;
				const schedule = () => {
					if (raf) return;
					raf = requestAnimationFrame(() => {
						raf = 0;
						setViewport({ w: window.innerWidth, h: window.innerHeight });
					});
				};
				window.addEventListener("resize", schedule);
				const vv = typeof window !== "undefined" ? window.visualViewport : void 0;
				if (vv) {
					vv.addEventListener("resize", schedule);
					vv.addEventListener("scroll", schedule);
				}
				let roDoc = null;
				let roRoot = null;
				let roCard = null;
				if (typeof ResizeObserver !== "undefined") {
					roDoc = new ResizeObserver(schedule);
					if (document.documentElement) roDoc.observe(document.documentElement);
					roRoot = new ResizeObserver(schedule);
					const root = document.getElementById("root");
					if (root) roRoot.observe(root);
					roCard = new ResizeObserver(schedule);
					const card = document.querySelector("[data-composer-card]");
					if (card) roCard.observe(card);
				}
				return () => {
					window.removeEventListener("resize", schedule);
					if (vv) {
						vv.removeEventListener("resize", schedule);
						vv.removeEventListener("scroll", schedule);
					}
					if (roDoc) roDoc.disconnect();
					if (roRoot) roRoot.disconnect();
					if (roCard) roCard.disconnect();
				};
			}, []);

			const toggle = useCallback(() => setOpen((v) => !v), []);

			// ---- derived data（业务口径与原先完全一致）----
			const payload = data ? data.payload : null;
			const balance = payload && Array.isArray(payload.balance_infos) ? payload.balance_infos[0] : null;
			const available = payload ? payload.is_available !== false : null;
			const currency = balance ? balance.currency : "CNY";
			const todayConsumed = data ? data.todayConsumed : null;
			const todayConsumedSource = data ? data.todayConsumedSource : "estimate";

			const conversationCost = conversation && typeof conversation.cost === "number" ? conversation.cost : null;
			const breakdown = conversation && Array.isArray(conversation.breakdown) ? conversation.breakdown : null;
			const formulaLines = breakdown ? breakdown.filter((b) => b !== null && typeof b === "object" && b.tokens > 0) : [];

			const balanceText = balance ? formatBalance(balance.total_balance, currency) : "--";
			const costText = conversationCost === null ? "--" : formatCost(conversationCost, currency);
			const todayText = todayConsumed === null
				? "--"
				: (todayConsumedSource === "official" ? "" : "≈") + formatBalance(todayConsumed, currency);
			const grantedText = balance ? formatBalance(balance.granted_balance, currency) : "--";
			const toppedText = balance ? formatBalance(balance.topped_up_balance, currency) : "--";

			// 金额变长时小幅缩字，避免挤压“本次消费”（不换行）。
			const balanceFont = balanceText.length > 10 ? 18 : balanceText.length > 7 ? 21 : 24;

			const stateDot = phase === "error" ? C.danger : phase === "loading" ? C.inkFaint : C.green;
			const chipText = available === false ? "不可用" : "可用";
			const chipStyle = {
				flex: "none",
				borderRadius: 999,
				padding: "1px 8px",
				fontSize: 10,
				lineHeight: "16px",
				fontWeight: 600,
				marginLeft: 2,
				background: available === false ? C.dangerBg : C.greenBg,
				color: available === false ? C.danger : C.greenText
			};

			// ---- 布局测量 + 三态（collapsed / expanded / balanceBadge）判定 ----
			// 渲染时直读真实布局：viewport 尺寸、输入栏 [data-composer-card] 矩形、
			// 右侧 gutter。事件（resize/visualViewport/ResizeObserver）只触发重渲染，
			// 判定本身在这里实时完成 —— 拖动窗口即近乎实时响应。
			const nowW = typeof window !== "undefined" ? window.innerWidth : viewport.w;
			const nowH = typeof window !== "undefined" ? window.innerHeight : viewport.h;
			const composerEl = typeof document !== "undefined" ? document.querySelector("[data-composer-card]") : null;
			const composerRect = composerEl ? composerEl.getBoundingClientRect() : null;

			const intersects = (a, b) =>
				b !== null
					&& a.right > b.left && a.left < b.right
					&& a.bottom > b.top && a.top < b.bottom;

			// ---- 预测布局：常态胶囊放在右下角是否安全（不等真正压住才切换）----
			const CAPSULE_W = 264;
			const CAPSULE_H = 84;
			const EXPANDED_H = 314;
			const collapsedRect = {
				left: nowW - 16 - CAPSULE_W,
				right: nowW - 16,
				top: nowH - 16 - CAPSULE_H,
				bottom: nowH - 16
			};
			const expandedRect = {
				left: nowW - 16 - CAPSULE_W,
				right: nowW - 16,
				top: nowH - 16 - EXPANDED_H,
				bottom: nowH - 16
			};

			// 回差（hysteresis）：进入徽标态按真实相交判定；退出需额外 24px 余量，
			// 防止临界尺寸反复拖动时 collapsed ↔ balanceBadge 抖动。
			const HYSTERESIS = 24;
			const hitsWithMargin = (rect, target, margin) => {
				if (target === null) return false;
				return intersects(
					rect,
					{
						left: target.left - margin,
						right: target.right + margin,
						top: target.top - margin,
						bottom: target.bottom + margin
					}
				);
			};

			const collapsedSafe = !hitsWithMargin(collapsedRect, composerRect, 0);
			const expandedSafe = !hitsWithMargin(expandedRect, composerRect, 0);
			// 辅助保险阈值（不作为核心判定，仅兜底“明显小窗口布局”）。
			const AUX_W = 860;
			const AUX_H = 580;
			const auxSmall = nowW < AUX_W || nowH < AUX_H;

			// ---- 余额徽标（balanceBadge）：右侧 gutter 定位 ----
			// 徽标：84×38，只显示余额，完全不可交互（pointer-events:none）。
			const BADGE_H = 38;
			const badgeText = balanceText;
			const badgeFont = badgeText.length > 9 ? 13 : badgeText.length > 6 ? 15 : 17;
			// 余额变长时徽标横向自适应增宽（不换行）。
			const badgeW = Math.min(160, Math.max(84, Math.round(badgeText.length * 10.5) + 30));

			// 右侧 gutter = 输入栏右边缘到页面右边缘的剩余空间（扣除安全边距）。
			const GUTTER_RIGHT_MARGIN = 12;
			const GUTTER_CLEARANCE = 6;
			const gutterW = composerRect ? (nowW - composerRect.right) : 0;
			// 徽标放得进 gutter：gutter ≥ 徽标宽 + 徽标距右 + 与输入栏间隙。
			const badgeFitsGutter = gutterW >= badgeW + GUTTER_RIGHT_MARGIN + GUTTER_CLEARANCE;

			// 徽标垂直位置：与输入栏垂直居中（badgeCenterY ≈ composerCenterY）；
			// 硬约束：徽标顶部不得高于输入栏顶部（绝不悬浮到正文区域）。
			let badgeBottom = 16;
			if (composerRect) {
				const centerY = (composerRect.top + composerRect.bottom) / 2;
				let bottomY = centerY + BADGE_H / 2;
				const topY = bottomY - BADGE_H;
				if (topY < composerRect.top) bottomY = composerRect.top + BADGE_H;
				badgeBottom = nowH - bottomY;
			}
			const badgeTopY = nowH - badgeBottom - BADGE_H;
			const badgeVerticallyFits = badgeTopY >= 8 && badgeTopY <= nowH - 8;

			// ---- 形态决议（离散三态 + hidden 内部态）----
			// 只降级：正常 → 更小 → 隐藏；绝不上浮、不局部上移、不用 transform scale。
			const modeRef = useRef("collapsed");
			const wasBadge = modeRef.current === "balanceBadge";

			let mode;
			if (wasBadge) {
				// 回差：需要输入栏碰撞消失 + 辅助阈值恢复（+30px）才回到常态。
				const clear = !hitsWithMargin(collapsedRect, composerRect, HYSTERESIS)
					&& nowW > AUX_W + 30 && nowH > AUX_H + 30;
				if (clear) mode = "collapsed";
				else mode = badgeFitsGutter && badgeVerticallyFits ? "balanceBadge" : "hidden";
			} else if (open && expandedSafe && !auxSmall) {
				mode = "expanded";
			} else if (collapsedSafe && !auxSmall) {
				mode = "collapsed";
			} else if (badgeFitsGutter && badgeVerticallyFits) {
				mode = "balanceBadge";
			} else {
				mode = "hidden";
			}

			const effectiveOpen = mode === "expanded";
			const hidden = mode === "hidden";

			// 回差状态记录（提交后同步，供下一帧判定用）。
			useEffect(() => {
				modeRef.current = mode;
			}, [mode]);

			// 展开态在窗口缩小到无法容纳时：直接收起（不移动详情卡片）。
			useEffect(() => {
				if (open && !(expandedSafe && !auxSmall)) setOpen(false);
			}, [open, expandedSafe, auxSmall]);

			// ---- inline styles ------------------------------------------------
			const card = {
				position: "absolute",
				right: 16,
				bottom: 16,
				zIndex: 30,
				pointerEvents: "auto", // shell.overlay 默认点击穿透，卡片必须显式收回
				boxSizing: "border-box",
				width: 264,
				borderRadius: 20,
				border: `1px solid ${hovered ? C.lineHover : C.line}`,
				background: `linear-gradient(180deg, ${C.white} 0%, ${C.bgTint} 55%, ${C.bgEnd} 100%)`,
				boxShadow: hovered ? "0 12px 30px rgba(23,35,60,0.12)" : "0 8px 24px rgba(23,35,60,0.08)",
				color: C.ink,
				fontSize: 12,
				lineHeight: "18px",
				padding: "8px 14px 0",
				display: "flex",
				flexDirection: "column",
				cursor: "pointer",
				userSelect: "none",
				transition: "border-color 180ms ease, box-shadow 180ms ease"
			};

			const contentCol = {
				position: "relative",
				zIndex: 1,
				flex: 1,
				minHeight: 0,
				display: "flex",
				flexDirection: "column",
				gap: 4
			};

			const headerRow = {
				display: "flex",
				alignItems: "center",
				gap: 6,
				height: 20,
				flex: "none"
			};

			const titleStyle = {
				flex: 1,
				minWidth: 0,
				display: "flex",
				alignItems: "center",
				fontSize: 12,
				fontWeight: 600,
				color: C.ink,
				whiteSpace: "nowrap",
				overflow: "hidden",
				textOverflow: "ellipsis"
			};

			const chevronButton = {
				flex: "none",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				width: 22,
				height: 22,
				border: `1px solid ${hovered ? "#D3E5FA" : C.waveDeep}`,
				borderRadius: "50%",
				padding: 0,
				background: hovered ? "#E4F1FF" : C.waveLight,
				color: C.inkSoft,
				cursor: "pointer",
				transform: `rotate(${effectiveOpen ? 180 : 0}deg)`,
				transition: "background 180ms ease, border-color 180ms ease, transform 220ms cubic-bezier(.4,0,.2,1)"
			};

			const mainRow = {
				display: "flex",
				alignItems: "center",
				gap: 8,
				height: 30,
				flex: "none"
			};

			const balanceValue = {
				fontSize: balanceFont,
				lineHeight: "30px",
				fontWeight: 750,
				color: C.inkStrong,
				letterSpacing: "-0.3px",
				fontVariantNumeric: "tabular-nums",
				whiteSpace: "nowrap"
			};

			const thisCostGroup = {
				marginLeft: "auto",
				display: "flex",
				alignItems: "baseline",
				gap: 4,
				whiteSpace: "nowrap"
			};

			const thisCostLabel = {
				color: C.inkFaint,
				fontSize: 11,
				lineHeight: "16px",
				fontWeight: 500
			};

			const thisCostValue = {
				color: C.ink,
				fontSize: 13,
				lineHeight: "18px",
				fontWeight: 600,
				fontVariantNumeric: "tabular-nums"
			};

			const collapseZone = {
				display: "flex",
				flexDirection: "column",
				minHeight: 0
			};

			const detailsWrap = {
				overflow: "hidden",
				maxHeight: effectiveOpen ? 178 : 0,
				opacity: effectiveOpen ? 1 : 0,
				transform: effectiveOpen ? "none" : "translateY(6px)",
				boxSizing: "border-box",
				display: "flex",
				flexDirection: "column",
				transition: "max-height 220ms cubic-bezier(.4,0,.2,1), opacity 200ms ease, transform 220ms ease"
			};

			const detailsInner = {
				display: "flex",
				flexDirection: "column",
				paddingTop: 2
			};

			const detailRow = {
				display: "flex",
				alignItems: "center",
				gap: 8,
				height: 42,
				boxSizing: "border-box"
			};

			const detailLabel = {
				color: C.inkSoft,
				fontSize: 12,
				lineHeight: "18px",
				fontWeight: 500,
				whiteSpace: "nowrap"
			};

			const detailValue = {
				marginLeft: "auto",
				minWidth: 0,
				color: C.ink,
				fontSize: 12.5,
				lineHeight: "18px",
				fontWeight: 600,
				fontVariantNumeric: "tabular-nums",
				whiteSpace: "nowrap",
				textAlign: "right",
				overflow: "hidden",
				textOverflow: "ellipsis"
			};

			const infoIcon = {
				flex: "none",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				width: 14,
				height: 14,
				borderRadius: "50%",
				color: C.inkFaint,
				cursor: "help",
				transition: "color 180ms ease"
			};

			const tipBox = {
				position: "absolute",
				bottom: "calc(100% + 8px)",
				right: 0,
				zIndex: 40,
				boxSizing: "border-box",
				width: 300,
				borderRadius: 12,
				border: `1px solid ${C.line}`,
				background: C.white,
				boxShadow: "0 12px 32px rgba(23,35,60,0.12)",
				padding: "10px 12px",
				fontSize: 11,
				lineHeight: "18px",
				color: C.ink,
				display: "flex",
				flexDirection: "column",
				gap: 4
			};

			const tipTitle = {
				fontWeight: 600,
				fontSize: 12,
				lineHeight: "18px",
				color: C.inkStrong,
				fontVariantNumeric: "tabular-nums"
			};

			const tipRow = {
				display: "flex",
				alignItems: "baseline",
				justifyContent: "space-between",
				gap: 8,
				fontVariantNumeric: "tabular-nums"
			};

			const tipLabel = {
				color: C.inkSoft,
				flex: "none",
				whiteSpace: "nowrap"
			};

			const tipFormula = {
				color: C.ink,
				textAlign: "right",
				whiteSpace: "nowrap",
				overflow: "hidden",
				textOverflow: "ellipsis"
			};

			const tipFooter = {
				color: C.inkFaint,
				fontSize: 10,
				lineHeight: "16px",
				marginTop: 2,
				borderTop: `1px solid ${C.line}`,
				paddingTop: 4,
				fontVariantNumeric: "tabular-nums"
			};

			const footerWrap = {
				overflow: "hidden",
				maxHeight: effectiveOpen ? 34 : 0,
				opacity: effectiveOpen ? 1 : 0,
				boxSizing: "border-box",
				display: "flex",
				flexDirection: "column",
				transition: "max-height 220ms cubic-bezier(.4,0,.2,1), opacity 200ms ease"
			};

			const footerInner = {
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				height: 30,
				paddingBottom: 4
			};

			const footerTime = {
				color: C.inkFaint,
				fontSize: 10,
				lineHeight: "14px",
				fontVariantNumeric: "tabular-nums"
			};

			const refreshButton = {
				flex: "none",
				display: "inline-flex",
				alignItems: "center",
				justifyContent: "center",
				width: 26,
				height: 26,
				border: 0,
				borderRadius: "50%",
				padding: 0,
				background: hovered ? "#EFF5FF" : "transparent",
				color: C.inkSoft,
				cursor: "pointer",
				transition: "background 180ms ease"
			};

			const infoButton = jsx("span", {
				role: "button",
				tabIndex: 0,
				"aria-label": "查看当前对话费用计算公式",
				title: "查看计算公式",
				style: { ...infoIcon, color: hovered ? C.blue : C.inkFaint },
				onClick: (e) => { e.stopPropagation(); },
				onMouseEnter: () => { setTipOpen(true); },
				onMouseLeave: () => { setTipOpen(false); },
				onFocus: () => { setTipOpen(true); },
				onBlur: () => { setTipOpen(false); },
				children: infoSvg
			});

			const rows = [
				{ key: "session", icon: iconChat, label: "当前会话已用", value: costText, trailing: conversationCost !== null ? infoButton : null },
				{ key: "today", icon: iconChart, label: "今日消费", value: todayText, trailing: null },
				{ key: "granted", icon: iconGift, label: "赠送", value: grantedText, trailing: null },
				{ key: "topped", icon: iconWallet, label: "充值总额", value: toppedText, trailing: null }
			];

			// ---- 余额徽标态（balanceBadge）：只显示余额，完全不可交互 ----
			// 独立渲染分支：DOM/React 渲染树中不存在 Chevron、标题、状态点、
			// “本次”、刷新等任何其它元素（非 visibility/opacity 隐藏）。
			// 停靠在输入栏右侧 gutter，垂直与输入栏居中（顶部不高于输入栏顶），
			// pointer-events:none —— 不抢鼠标事件、不挡输入、不挡发送按钮。
			if (hidden) return null;
			if (mode === "balanceBadge") {
				return jsx("div", {
					role: "status",
					"aria-live": "polite",
					"aria-label": `DeepSeek 余额 ${badgeText}`,
					"data-plugin": "dsh-deepseek-quota",
					"data-mode": "balanceBadge",
					title: phase === "error" ? `更新失败：${message}` : void 0,
					style: {
						position: "absolute",
						right: GUTTER_RIGHT_MARGIN,
						bottom: badgeBottom,
						zIndex: 30,
						pointerEvents: "none", // 只读徽标，完全不可交互
						boxSizing: "border-box",
						width: badgeW, // 真实 wrapper 尺寸 = 徽标尺寸（84×38 起，长余额自适应增宽）
						height: BADGE_H,
						borderRadius: 16,
						border: `1px solid ${C.line}`,
						background: `linear-gradient(180deg, ${C.white} 0%, ${C.bgTint} 60%, ${C.bgEnd} 100%)`,
						boxShadow: "0 4px 14px rgba(23,35,60,0.08)",
						display: "flex",
						alignItems: "center",
						justifyContent: "center",
						overflow: "hidden",
						userSelect: "none"
					},
					children: jsxs(Fragment, {
						children: [
							jsx("span", {
								key: badgeText,
								style: {
									position: "relative",
									zIndex: 1,
									fontSize: badgeFont,
									lineHeight: "20px",
									fontWeight: 700,
									color: C.inkStrong,
									letterSpacing: "-0.2px",
									fontVariantNumeric: "tabular-nums",
									whiteSpace: "nowrap",
									animation: "dsh-quota-num-in 300ms ease"
								},
								children: badgeText
							}),
							// 底部 3~5px 极浅水波（品牌延续，不抢视觉）。
							jsx("div", {
								style: {
									position: "absolute",
									left: 0,
									right: 0,
									bottom: 0,
									height: 6,
									overflow: "hidden",
									borderRadius: "0 0 16px 16px",
									pointerEvents: "none"
								},
								children: jsx("svg", {
									viewBox: "0 0 84 6",
									preserveAspectRatio: "none",
									style: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
									children: jsx("path", {
										d: "M0 3 C14 1 28 1 42 3 C56 5 70 5 84 3 L84 6 L0 6 Z",
										fill: C.waveLight,
										opacity: 0.9
									})
								})
							}),
							// 右下角极小的淡蓝鲸尾。
							jsx(Whale, {
								width: 14,
								opacity: 0.18,
								style: { position: "absolute", right: 2, bottom: 0 }
							})
						]
					})
				});
			}

			return jsx("div", {
				role: "status",
				"aria-live": "polite",
				"aria-expanded": effectiveOpen,
				"data-plugin": "dsh-deepseek-quota",
				"data-mode": mode,
				title: phase === "error" ? `更新失败：${message}` : void 0,
				style: card,
				onClick: toggle,
				onMouseEnter: () => { setHovered(true); },
				onMouseLeave: () => { setHovered(false); setTipOpen(false); },
				children: jsxs(Fragment, {
					children: [
						jsxs("div", {
							style: contentCol,
							children: [
								jsxs("div", {
									style: headerRow,
									children: [
										jsx("span", {
											style: {
												flex: "none",
												width: 8,
												height: 8,
												borderRadius: "50%",
												background: stateDot,
												transition: "background 200ms ease"
											},
											"aria-hidden": true
										}),
										jsx("span", { style: titleStyle, children: effectiveOpen ? "DeepSeek 额度" : "DeepSeek" }),
										jsx("button", {
											type: "button",
											style: chevronButton,
											"aria-label": effectiveOpen ? "收起详情" : "展开详情",
											onClick: (e) => { e.stopPropagation(); toggle(); },
											children: chevronSvg
										})
									]
								}),
								jsxs("div", {
									style: mainRow,
									children: [
										jsx("span", {
											key: balanceText,
											style: { ...balanceValue, animation: "dsh-quota-num-in 300ms ease" },
											children: balanceText
										}),
										!effectiveOpen && currentSessionId !== void 0
											? jsxs("span", {
												style: thisCostGroup,
												children: [
													jsx("span", { style: thisCostLabel, children: "本次" }),
													jsx("span", { key: costText, style: { ...thisCostValue, animation: "dsh-quota-num-in 300ms ease" }, children: costText })
												]
											})
											: effectiveOpen && balance
												? jsx("span", { style: chipStyle, children: chipText })
												: null
									]
								}),
								jsxs("div", {
									style: collapseZone,
									children: [
										jsx(WaveBand, { open: effectiveOpen }),
										jsxs("div", {
											style: detailsWrap,
											children: [
												jsxs("div", {
													style: detailsInner,
													children: rows.map((row, i) => jsxs("div", {
														style: {
															...detailRow,
															borderTop: i > 0 ? "1px solid #F1F5FB" : void 0
														},
														children: [
															jsx("span", { style: { color: C.inkFaint, display: "inline-flex", flex: "none" }, children: row.icon }),
															jsx("span", { style: detailLabel, children: row.label }),
															jsx("span", { key: row.key + row.value, style: { ...detailValue, animation: "dsh-quota-num-in 300ms ease" }, children: row.value }),
															row.trailing ? row.trailing : null
														]
													}, row.key))
												})
											]
										}),
										jsxs("div", {
											style: footerWrap,
											children: [
												jsxs("div", {
													style: footerInner,
													children: [
														jsx("span", { style: footerTime, children: updatedAt ? `更新于 ${formatTime(updatedAt)}` : "更新于 --" }),
														jsx("button", {
															type: "button",
															style: refreshButton,
															"aria-label": "刷新额度",
															title: "刷新",
															disabled: spinning,
															onClick: (e) => { e.stopPropagation(); load(); },
															children: refreshIcon(spinning)
														})
													]
												})
											]
										})
									]
								})
							]
						}),
						tipOpen && currentSessionId !== void 0 && conversationCost !== null && formulaLines.length > 0
							? jsx("div", {
								role: "tooltip",
								style: tipBox,
								children: jsxs(Fragment, {
									children: [
										jsx("div", { style: tipTitle, children: `当前对话费用 = ${formatCost(conversationCost, currency)}` }),
										...formulaLines.map((b) => jsxs("div", {
											style: tipRow,
											children: [
												jsx("span", { style: tipLabel, children: b.label }),
												jsx("span", {
													style: tipFormula,
													children: `${formatTokens(b.tokens)} tok × ${formatRate(b.rate)} = ${formatCost(b.subtotal, currency)}`
												})
											]
										}, b.label)),
										jsx("div", {
											style: tipFooter,
											children: `合计 ${formatCost(conversationCost, currency)} · 按消息时刻官方价格表计价（含峰谷）`
										})
									]
								})
							})
							: null
					]
				})
			});
		}

		// ---- client plugin body -----------------------------------------
		const inject = ["slots"];

		function apply(ctx) {
			ctx.slots.inject("shell.overlay", () => ctx.slots.register({
				name: "shell.overlay",
				id: "deepseek-quota",
				order: 100,
				label: "DeepSeek 额度"
			}, DeepSeekQuotaBadge));
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

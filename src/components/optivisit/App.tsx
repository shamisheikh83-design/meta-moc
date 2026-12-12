import { Fragment, createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { BottomMenu, SidePanel, type MenuItem } from "./AppMenu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar, CalendarDayButton } from "@/components/ui/calendar";
import { store, uid, hashPin, VISIT_STATUSES, OUTCOMES, VISIT_PURPOSES, SHOP_CATEGORIES, VISIT_ACTIVITIES, LENS_MAIN_CATEGORIES, LENS_MATERIALS, LENS_COATINGS, type Visit, type Retailer, type Salesman, type Product, type VisitPlan, type VisitStatus, type Outcome, type ShopCategory, type VisitActivity, type LensCoating, type CustomCategories } from "@/lib/optivisit-store";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { THEME_PALETTE, THEME_PRESETS, NO_FILL, getTheme, setTheme, applyTheme, defaultTheme, type AppTheme, ICON_PACKS, DEFAULT_ICON_PACK, getIconPack, type IconPack } from "@/lib/optivisit-theme";
import { Switch } from "@/components/ui/switch";
import { APP_FONTS, APP_VIEWS, DISPLAY_EVENT, MENU_SIZES, TEXT_SIZES, applyDisplay, defaultDisplay, getDisplay, panelShowsNames, setDisplay, type DisplayPrefs } from "@/lib/optivisit-display";
import { startPresence } from "@/lib/optivisit-presence";
import { checkLiveSync } from "@/lib/optivisit-sync";
import { closeTopOverlay, guardBackButton } from "@/lib/optivisit-back";
import { eraseData } from "@/lib/optivisit-db";
import { checkLoginUser, startLoginTracking } from "@/lib/login-records";

import { FileBarChart, LayoutDashboard, ClipboardList, BarChart3, Store, Settings as SettingsIcon, Plus, Trash2, LogOut, MapPin, Phone, User, Users, Calendar as CalendarIcon, Check, X, Pencil, Upload, ChevronDown, Search, ArrowUpDown, TrendingUp, TrendingDown, Minus, Target, Lock, AlertTriangle, Clock, AlertCircle, RotateCcw, Package, ChevronsUpDown, Building2, ThumbsUp, Repeat2, CalendarDays, Download, Sparkles, ListChecks, SlidersHorizontal, ArrowLeftRight, ALargeSmall, ChevronRight, History } from "lucide-react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { AccessControl, hasNoAccessView } from "./AccessControl";
import { OnlineUsers } from "./OnlineUsers";
import { useOnSync } from "./useOnSync";
import { SystemMonitor } from "./SystemMonitor";
import { Documents } from "./Documents";
import { ImportHelpDialog, IncompleteImportDialog } from "./ImportDialogs";
import { cellOf, missingColumns } from "@/lib/import-columns";
import { BackupRestore } from "./BackupRestore";
import { SuperUserPinDialog } from "./SuperUserPinDialog";
import { LoginRecords } from "./LoginRecords";
import { ReportsAnalytics } from "./ReportsAnalytics";
import { ShopFilterBar } from "./ShopFilterBar";
import { ConnectionDot } from "./ConnectionDot";
import { NO_SHOP_FILTERS, filterShops, shopFilterOptions, type ShopFilterKey } from "@/lib/retailer-filters";
import { accessStore, can, scopedSalesmanIds, isScopedRole, matchSuperUserPin, canSeeOnlineUsers, wasLoggedOut, type AppUser } from "@/lib/optivisit-access";
import { addDaysToDateKey, addMonthsToMonthKey, appDateKey, appDayStartMs, appHour, appMonthKey, appTimestampOnDate, formatAppDate, formatAppDateTime, formatAppTime, localDateFromKey } from "@/lib/app-time";
import { countVisitsByRetailer, filterVisitsForReport, isVisitInDateRange, lastVisitByRetailer, PLANNER_END_YEAR, PLANNER_START_YEAR, summarizeCoverage, visitCountBucket, visitRangeForPreset, VISIT_COUNT_BUCKETS, type VisitCountBucket, type VisitRangePreset } from "@/lib/visit-counts";
import { buildCityReport, emptyCityTotals, isComplaintVisit, isRecoveryVisit, isVisitMade, normalizeCity, successSummary, statusLabel, visitKind, VISIT_KINDS, type VisitKind } from "@/lib/report-counts";
import { visibilityFor } from "@/lib/visibility";
import { acknowledge, acksFor, CHANGE_VIEWS, knownAreas, markAdded, markChanged, matchesView, type ChangeView } from "@/lib/shop-flags";
import { ShopFlag } from "./ShopFlag";
import { BuildVersion } from "./BuildVersion";


const OPEN_RETAILERS_EVENT = "ov-open-retailers";

type Tab = "dashboard" | "visits" | "planner" | "retailers" | "products" | "reports" | "logins" | "settings";

/** In menu order: the phone bar keeps the first four the user may open, the rest go under "More". */
const MENU: MenuItem<Tab>[] = [
  { id: "dashboard", label: "Home", icon: LayoutDashboard },
  { id: "visits", label: "Visits", icon: ClipboardList },
  { id: "planner", label: "Planner", icon: CalendarDays },
  { id: "retailers", label: "Team", icon: Users },
  { id: "products", label: "Products", icon: Package },
  { id: "reports", label: "Reports", longLabel: "Reports & Analytics", icon: FileBarChart },
  { id: "logins", label: "Logins", longLabel: "Login Records", icon: History },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

export function OptiVisitApp({ onLock, onLoggedOut }: { onLock: () => void; onLoggedOut: () => void }) {
  const [tab, setTab] = useState<Tab>("dashboard");
  const [visits, setVisits] = useState<Visit[]>([]);
  const [retailers, setRetailers] = useState<Retailer[]>([]);
  const [salesmen, setSalesmen] = useState<Salesman[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [visitsSelectionByUser, setVisitsSelectionByUser] = useState<Record<string, string[]>>({});
  const visitFilterUserKey = currentUser?.id ?? "owner";
  const [accessVersion, setAccessVersion] = useState(0);

  // The menu follows this user's choices in View & Text Size.
  const [display, setDisplayPrefs] = useState<DisplayPrefs>(() => getDisplay(accessStore.getCurrentUserId()));
  useEffect(() => {
    const onDisplay = (e: Event) => setDisplayPrefs((e as CustomEvent<DisplayPrefs>).detail);
    window.addEventListener(DISPLAY_EVENT, onDisplay);
    return () => window.removeEventListener(DISPLAY_EVENT, onDisplay);
  }, []);

  // Wide enough for the side panel to show names without squeezing the page.
  const [roomy, setRoomy] = useState(() => window.matchMedia("(min-width: 1280px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1280px)");
    const onChange = () => setRoomy(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  // Tabs visited, newest last: where Back leads.
  const tabTrail = useRef<Tab[]>([]);
  const openTab = (next: Tab) => {
    if (next !== tab) tabTrail.current = [...tabTrail.current.slice(-19), tab];
    setTab(next);
  };

  const loadUser = () => {
    const id = accessStore.getCurrentUserId();
    const users = accessStore.getUsers();
    const user = id ? (users.find((u) => u.id === id) ?? null) : null;
    // The signed-in account was deleted (maybe on another device): lock, never fall back to full access.
    if (id && !user && users.length > 0) {
      store.setSession(false);
      accessStore.setCurrentUserId(null);
      onLock();
      return;
    }
    // A Super User signed this account out from another device.
    if (user && wasLoggedOut(user)) {
      store.setSession(false);
      accessStore.setCurrentUserId(null);
      onLoggedOut();
      return;
    }
    setCurrentUser(user);
    applyTheme(getTheme(id));
    applyDisplay(getDisplay(id));
    setAccessVersion((v) => v + 1);
  };

  const loadData = () => {
    setVisits(store.getVisits());
    setRetailers(store.getRetailers());
    setSalesmen(store.getSalesmen());
    setProducts(store.getProducts());
    loadUser();
  };
  useEffect(loadData, []);
  useOnSync(loadData);

  // Login Records: note who is using the app and for how long.
  useEffect(() => startLoginTracking(), []);
  useEffect(() => checkLoginUser(), [accessVersion]);
  useEffect(() => checkLiveSync(), [accessVersion]);

  // Everyone signed in is announced, whether or not they may see the list themselves.
  useEffect(() => {
    if (!currentUser) return;
    return startPresence(currentUser.id, currentUser.name);
  }, [currentUser?.id, currentUser?.name]);

  const allowed = (p: string) => can(currentUser, p);
  const hasUsers = typeof window !== "undefined" && accessStore.getUsers().length > 0;
  const menuItems = MENU.filter(
    ({ id }) => id === "settings" || allowed(id === "logins" ? "records.view" : `tab.${id}`)
  );
  const visibleTabs = menuItems.map((item) => item.id);
  const panelNames = panelShowsNames(display, roomy);
  const togglePanel = () =>
    setDisplay(accessStore.getCurrentUserId(), { ...display, panel: panelNames ? "icons" : "names" });

  useEffect(() => {
    if (!visibleTabs.includes(tab)) setTab(visibleTabs[0] ?? "settings");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessVersion]);

  // Back closes what is open, then walks back through the tabs. It never leaves the app.
  const onBack = useRef(() => {});
  onBack.current = () => {
    if (closeTopOverlay()) return;
    let previous = tabTrail.current.pop();
    while (previous && (previous === tab || !visibleTabs.includes(previous))) previous = tabTrail.current.pop();
    const target = previous ?? visibleTabs[0];
    if (target && target !== tab) return setTab(target);
    toast("Back keeps you in the app", { id: "ov-back", description: "To sign out, use the sign-out icon at the top." });
  };
  useEffect(() => guardBackButton(() => onBack.current()), []);

  // "Add a retailer" link in New Visit: open the Team tab (it starts on its Retailers list).
  const goRetailers = useRef(() => {});
  goRetailers.current = () => openTab("retailers");
  useEffect(() => {
    const go = () => goRetailers.current();
    window.addEventListener(OPEN_RETAILERS_EVENT, go);
    return () => window.removeEventListener(OPEN_RETAILERS_EVENT, go);
  }, []);

  const scopeIds = scopedSalesmanIds(currentUser);
  const visibleRetailers = useMemo(() => {
    if (!scopeIds) return retailers;
    return retailers.filter(
      (r) =>
        (r.salesmanId && scopeIds.includes(r.salesmanId)) ||
        (!r.salesmanId && r.addedByUserId === currentUser?.id)
    );
  }, [retailers, scopeIds?.join(","), currentUser?.id]);

  const visibleRetailerIds = useMemo(() => new Set(visibleRetailers.map((r) => r.id)), [visibleRetailers]);

  const visibleVisits = useMemo(
    () => (scopeIds ? visits.filter((v) => visibleRetailerIds.has(v.retailerId)) : visits),
    [visits, visibleRetailerIds, !!scopeIds]
  );

  const visibleSalesmen = useMemo(
    () => (scopeIds ? salesmen.filter((s) => scopeIds.includes(s.id)) : salesmen),
    [salesmen, scopeIds?.join(",")]
  );

  const visibleProducts = useMemo(
    () => (scopeIds ? products.filter((p) => p.addedByUserId === currentUser?.id) : products),
    [products, !!scopeIds, currentUser?.id]
  );

  // A saved visit can also give its shop an area, so the shops are read again too.
  const refreshVisits = () => {
    setVisits(store.getVisits());
    setRetailers(store.getRetailers());
  };
  const refreshRetailers = () => setRetailers(store.getRetailers());
  const refreshSalesmen = () => setSalesmen(store.getSalesmen());
  const refreshProducts = () => setProducts(store.getProducts());


  return (
    <div className="min-h-screen bg-background pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
      <Tabs value={tab} onValueChange={(v) => openTab(v as Tab)}>
        <header className="sticky top-0 z-20 ov-toolbar shadow-sm">
          <div className="px-3 sm:px-4 h-14 md:h-16 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:gap-3">
            <div className="flex min-w-0 items-center gap-2">
              {/* The app's own icon (gold glasses frame), same as the installed app. */}
              <img src="/icons/icon-192.png" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-[10px] ring-1 ring-white/40" />
              <div className="min-w-0">
                <div className="truncate text-sm md:text-base font-semibold leading-none">Meta Opti Connect</div>
                <div className="mt-0.5 truncate text-[0.625rem] capitalize opacity-80">
                  {tab === "dashboard" ? "home" : tab === "retailers" ? "team" : tab === "logins" ? "login records" : tab === "reports" ? "reports & analytics" : tab}
                </div>
              </div>
            </div>

            {/* Dot, name, signed-in list, sign out. Phones: the name sits above the two buttons. */}
            <div className="flex min-w-0 flex-col items-end gap-0.5 md:flex-row md:items-center md:gap-3">
              {currentUser?.name && (
                <div className="flex max-w-[7.5rem] items-center gap-1.5 text-[0.6875rem] font-semibold leading-4 max-[359px]:max-w-[7rem] sm:max-w-[12rem] md:text-xs">
                  <ConnectionDot />
                  <span className="truncate">{currentUser.name}</span>
                </div>
              )}
              <div className="flex items-center gap-1 sm:gap-2">
                {currentUser && canSeeOnlineUsers(currentUser) && <OnlineUsers currentUser={currentUser} />}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-current hover:bg-white/15 md:h-8 md:px-3"
                  aria-label="Sign out"
                  title="Sign out"
                  onClick={() => { store.setSession(false); accessStore.setCurrentUserId(null); onLock(); }}
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </header>

        {/* Tablets and computers: the side panel beside the page. */}
        <div className="md:flex md:items-start">
        <SidePanel items={menuItems} current={tab} onOpen={openTab} size={display.menuSize} showNames={panelNames} onToggle={togglePanel} />
        <main className="min-w-0 max-w-6xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4 md:flex-1 md:pb-8">
          {visibleTabs.includes("dashboard") && (
            <TabsContent value="dashboard">
              <Dashboard visits={visibleVisits} retailers={visibleRetailers} salesmen={visibleSalesmen} currentUser={currentUser} allowed={allowed} onVisitSaved={refreshVisits} />
            </TabsContent>
          )}
          {visibleTabs.includes("visits") && (
            <TabsContent value="visits">
              <VisitsTab
                visits={visibleVisits}
                retailers={visibleRetailers}
                salesmen={visibleSalesmen}
                refresh={refreshVisits}
                allowed={allowed}
                userKey={visitFilterUserKey}
                picked={visitsSelectionByUser[visitFilterUserKey] ?? null}
                onPickedChange={(selected) =>
                  setVisitsSelectionByUser((current) => ({ ...current, [visitFilterUserKey]: selected }))
                }
              />
            </TabsContent>
          )}
          {visibleTabs.includes("planner") && (
            <TabsContent value="planner">
              <Planner retailers={visibleRetailers} salesmen={visibleSalesmen} currentUser={currentUser} allowed={allowed} />
            </TabsContent>
          )}
          {visibleTabs.includes("retailers") && (
            <TabsContent value="retailers">
              <Team
                retailers={visibleRetailers}
                visits={visibleVisits}
                salesmen={visibleSalesmen}
                allSalesmen={salesmen}
                refreshRetailers={() => { refreshRetailers(); refreshVisits(); }}
                refreshSalesmen={() => { refreshSalesmen(); refreshVisits(); }}
                currentUser={currentUser}
                allowed={allowed}
              />
            </TabsContent>
          )}
          {visibleTabs.includes("products") && (
            <TabsContent value="products">
              <Products products={visibleProducts} currentUser={currentUser} allowed={allowed} refresh={refreshProducts} />
            </TabsContent>
          )}
          {visibleTabs.includes("reports") && (
            <TabsContent value="reports">
              <ReportsAnalytics visits={visits} retailers={retailers} salesmen={salesmen} currentUser={currentUser} canPdf={allowed("reports.pdf")} />
            </TabsContent>
          )}
          {visibleTabs.includes("logins") && (
            <TabsContent value="logins">
              <LoginRecords
                currentUser={currentUser}
                canChooseDates={allowed("records.dateFilter")}
                canChoosePeople={allowed("records.salesmanFilter")}
              />
            </TabsContent>
          )}
          <TabsContent value="settings">
            <SettingsPanel
              onLock={onLock}
              currentUser={currentUser}
              hasUsers={hasUsers}
              onAccessChanged={loadUser}
            />
          </TabsContent>
        </main>
        </div>

        {/* Phones: the bar along the bottom. */}
        <BottomMenu items={menuItems} current={tab} onOpen={openTab} size={display.menuSize} />
      </Tabs>
    </div>
  );
}

/* ---------------- Dashboard ---------------- */
function greetingFor(d: Date) {
  const h = appHour(d);
  if (h >= 4 && h < 11) return "Good Morning";
  if (h >= 11 && h < 15) return "Good Noon";
  if (h >= 15 && h < 18) return "Good Afternoon";
  if (h >= 18 && h < 21) return "Good Evening";
  if (h >= 21 || h < 1) return "Good Night";
  return "Hello Night Rider";
}

function Dashboard({
  visits,
  retailers,
  salesmen,
  currentUser,
  allowed,
  onVisitSaved,
}: {
  visits: Visit[];
  retailers: Retailer[];
  salesmen: Salesman[];
  currentUser?: AppUser | null;
  allowed: (p: string) => boolean;
  onVisitSaved: () => void;
}) {
  const [newVisitOpen, setNewVisitOpen] = useState(false);
  const canCreateVisit = allowed("visit.create");
  const canAdjust = allowed("report.filters");
  const canExport = allowed("report.export");
  const reportShown: Record<ChartKey, boolean> = {
    status: allowed("report.visitStatus"),
    outcome: allowed("report.outcome"),
    city: allowed("report.city"),
  };
  const now = new Date();
  // Days and months are counted on the app clock (PKT), whatever the device is set to.
  const today = appDateKey(now);
  const thisMonth = appMonthKey(now);
  const yesterdayStr = addDaysToDateKey(today, -1);
  const lastMonth = addMonthsToMonthKey(thisMonth, -1);

  const [drill, setDrill] = useState<null | { title: string; kind: "visits" | "retailers" | "places"; visits?: Visit[]; retailers?: Retailer[] }>(null);
  const canDrill = allowed("dashboard.drilldown");
  /** A summary card only opens its list for users allowed to see it. */
  const drillInto = (next: NonNullable<typeof drill>) => (canDrill ? () => setDrill(next) : undefined);

  const settings = store.getSettings();

  // Per-user "show only the cards I picked" preference, kept on this device.
  const cardPrefKey = `ov_dash_cards_${currentUser?.id ?? "owner"}`;
  const [pickMode, setPickMode] = useState(false);
  const [pickedCards, setPickedCards] = useState<string[] | null>(null);
  const [cardOrder, setCardOrder] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(cardPrefKey);
      const saved = raw ? (JSON.parse(raw) as { on?: boolean; ids?: string[]; order?: string[]; v?: number }) : null;
      let ids = Array.isArray(saved?.ids) ? saved.ids : null;
      // Choices saved before Cities and Areas were merged and the period card was added.
      if (ids && saved?.v !== 2) {
        if (ids.includes("cities") || ids.includes("areas")) {
          ids = [...ids.filter((id) => id !== "cities" && id !== "areas"), "cities-areas"];
        }
        ids = [...ids, "period-visits"];
      }
      setPickMode(!!saved?.on);
      setPickedCards(ids);
      setCardOrder(Array.isArray(saved?.order) ? saved.order : []);
    } catch {
      setPickMode(false);
      setPickedCards(null);
      setCardOrder([]);
    }
  }, [cardPrefKey]);
  const savePickPref = (on: boolean, ids: string[] | null, order: string[] = cardOrder) => {
    setPickMode(on);
    setPickedCards(ids);
    setCardOrder(order);
    try {
      localStorage.setItem(cardPrefKey, JSON.stringify({ on, ids, order, v: 2 }));
    } catch {
      /* preference just won't persist */
    }
  };

  const savedViews = useChartViews();
  const savedRange = useReportRange(currentUser?.id ?? "owner");
  const salesmanFilter = useSalesmanFilter(currentUser?.id ?? "owner");
  // Without Adjust View everyone gets the standard report: last 30 days, all salesmen, usual charts.
  // Choices another user saved on this device must not hide figures from someone who cannot change them.
  const chartViews = canAdjust ? savedViews : { ...savedViews, views: DEFAULT_VIEWS };
  const range = canAdjust ? savedRange : { ...savedRange, preset: "monthly" as const, ...presetRange("monthly") };
  // Ignore saved names of salesmen that no longer exist so they can't silently empty the reports.
  const activeSalesmen = canAdjust ? salesmanFilter.selected.filter((n) => salesmen.some((s) => s.name === n)) : [];

  // Visits inside the From / To dates (and salesmen) picked in Adjust View.
  const periodVisits = filterVisitsForReport(visits, range.from, range.to, activeSalesmen);
  const periodDate = (key: string) =>
    formatAppDate(new Date(appDayStartMs(key)), {
      day: "numeric",
      month: "short",
      ...(range.from.slice(0, 4) !== range.to.slice(0, 4) ? { year: "2-digit" as const } : {}),
    });
  const periodText = `${periodDate(range.from)} – ${periodDate(range.to)}`;

  // Every card counts the picked date range and salesmen. Trends compare with the period of the same
  // length just before it.
  const periodDays = Math.round((appDayStartMs(range.to) - appDayStartMs(range.from)) / 86400000) + 1;
  const prevTo = addDaysToDateKey(range.from, -1);
  const prevFrom = addDaysToDateKey(prevTo, -(periodDays - 1));
  const prevVisits = filterVisitsForReport(visits, prevFrom, prevTo, activeSalesmen);
  const success = successSummary(periodVisits);
  const successPrev = successSummary(prevVisits);

  // Today / this week / this month: the part of the picked period that falls in them. The comparison with
  // the day, week or month before is only shown while the picked period reaches today.
  const picked = activeSalesmen.length ? visits.filter((v) => activeSalesmen.includes(v.salesman)) : visits;
  const reachesToday = range.to >= today;
  const weekStart = addDaysToDateKey(today, -6);
  const dayKey = (v: Visit) => appDateKey(v.date);
  const visitsTodayList = periodVisits.filter((v) => dayKey(v) === today);
  const visitsThisWeek = periodVisits.filter((v) => dayKey(v) >= weekStart && dayKey(v) <= today);
  const visitsMonth = periodVisits.filter((v) => appMonthKey(v.date) === thisMonth);
  const visitsYesterday = picked.filter((v) => dayKey(v) === yesterdayStr).length;
  const visitsLastWeek = picked.filter((v) => dayKey(v) >= addDaysToDateKey(today, -13) && dayKey(v) < weekStart).length;
  const visitsLastMonth = picked.filter((v) => appMonthKey(v.date) === lastMonth).length;

  // Shops of the picked salesmen, plus any shop they visited in the period (as City wise Analysis counts them).
  const visitedIds = new Set(periodVisits.map((v) => v.retailerId));
  const salesmanNameById = new Map(salesmen.map((s) => [s.id, s.name]));
  const scopedRetailers = retailers.filter(
    (r) => !activeSalesmen.length || visitedIds.has(r.id) || activeSalesmen.includes(salesmanNameById.get(r.salesmanId ?? "") ?? "")
  );
  const visitedShops = scopedRetailers.filter((r) => visitedIds.has(r.id)).length;
  const staleRetailers = scopedRetailers.filter((r) => !visitedIds.has(r.id));

  const complaints = periodVisits.filter(isComplaintVisit);
  const complaintsPrev = prevVisits.filter(isComplaintVisit);
  const recovery = periodVisits.filter(isRecoveryVisit);
  const recoveryPrev = prevVisits.filter(isRecoveryVisit);
  const notMet = periodVisits.filter((v) => v.outcome === "Not Met");
  const notMetPrev = prevVisits.filter((v) => v.outcome === "Not Met");

  const retailerById = new Map(retailers.map((r) => [r.id, r]));
  // The cities and areas visited: the card counts them, tapping it lists exactly those.
  const placesFor = (list: Visit[]) => {
    const cities = new Set<string>();
    const areas = new Map<string, { name: string; cities: Set<string> }>();
    list.forEach((v) => {
      const r = retailerById.get(v.retailerId);
      const city = visitCity(v, r);
      if (city) cities.add(city);
      const area = (v.area || r?.area || (r?.address || "").split(",")[0] || "").trim();
      if (!area) return;
      const entry = areas.get(area.toLowerCase()) ?? { name: area, cities: new Set<string>() };
      if (city) entry.cities.add(city);
      areas.set(area.toLowerCase(), entry);
    });
    return {
      cities: Array.from(cities).sort((a, b) => a.localeCompare(b)),
      areas: Array.from(areas.values(), (a) => ({ name: a.name, cities: Array.from(a.cities).sort().join(", ") })).sort((a, b) => a.name.localeCompare(b.name)),
    };
  };
  const places = placesFor(periodVisits);
  const placesPrev = placesFor(prevVisits);

  const dashboardCards: { id: string; label: string; el: React.ReactNode }[] = [
    { id: "visits-today", label: "Visits today", el: (
              <StatCard
              label="Visits today"
              value={visitsTodayList.length}
              icon={<ClipboardList />}
              trend={reachesToday ? trendOf(visitsTodayList.length, visitsYesterday) : undefined}
              trendCaption="vs yesterday"
              onClick={drillInto({ title: "Visits today", kind: "visits", visits: visitsTodayList })}
            />
    ) },
    { id: "this-week", label: "This week", el: (
              <StatCard
              label="This week"
              value={visitsThisWeek.length}
              icon={<Clock />}
              trend={reachesToday ? trendOf(visitsThisWeek.length, visitsLastWeek) : undefined}
              trendCaption="vs last week"
              onClick={drillInto({ title: "Visits this week", kind: "visits", visits: visitsThisWeek })}
            />
    ) },
    { id: "this-month", label: "This month", el: (
              <StatCard
              label="This month"
              value={visitsMonth.length}
              icon={<CalendarIcon />}
              trend={reachesToday ? trendOf(visitsMonth.length, visitsLastMonth) : undefined}
              trendCaption="vs last month"
              onClick={drillInto({ title: "Visits this month", kind: "visits", visits: visitsMonth })}
            />
    ) },
    // Only users who can set the From / To dates get the card that depends on them.
    ...(allowed("module.reports") ? [{ id: "period-visits", label: "Selected period", el: (
              <StatCard
              label="Selected period"
              value={periodVisits.length}
              icon={<CalendarDays />}
              caption={activeSalesmen.length ? `${periodText} · ${activeSalesmen.length} salesm${activeSalesmen.length === 1 ? "an" : "en"}` : periodText}
              onClick={drillInto({ title: `Visits ${periodText}`, kind: "visits", visits: periodVisits })}
            />
    ) }] : []),
    { id: "cities-areas", label: "Cities / Areas", el: (
              <StatCard
              label="Cities / Areas"
              value={`${places.cities.length} / ${places.areas.length}`}
              icon={<Building2 />}
              trend={[trendOf(places.cities.length, placesPrev.cities.length), trendOf(places.areas.length, placesPrev.areas.length)]}
              trendCaption="Cities / Areas vs previous period"
              onClick={drillInto({ title: `Cities / Areas ${periodText}`, kind: "places" })}
            />
    ) },
    { id: "retailers", label: "Retailers", el: (
              <StatCard
              label="Retailers"
              value={scopedRetailers.length}
              icon={<Store />}
              caption={`${visitedShops} visited in period`}
              onClick={drillInto({ title: "Retailers", kind: "retailers", retailers: scopedRetailers })}
            />
    ) },
    { id: "recovery-visits", label: "Recovery visits", el: (
              <StatCard
              label="Recovery visits"
              value={recovery.length}
              icon={<RotateCcw />}
              trend={trendOf(recovery.length, recoveryPrev.length)}
              trendCaption="vs previous period"
              onClick={drillInto({ title: `Recovery visits ${periodText}`, kind: "visits", visits: recovery })}
            />
    ) },
    { id: "complaints", label: "Complaints", el: (
              <StatCard
              label="Complaints"
              value={complaints.length}
              icon={<AlertCircle />}
              trend={trendOf(complaints.length, complaintsPrev.length)}
              trendCaption="vs previous period"
              goodDirection="down"
              onClick={drillInto({ title: `Complaints ${periodText}`, kind: "visits", visits: complaints })}
            />
    ) },
    { id: "needs-attention", label: "Needs attention", el: (
              <StatCard
              label="Needs attention"
              value={staleRetailers.length}
              icon={<AlertTriangle />}
              accent="orange"
              caption="not visited in period"
              onClick={drillInto({ title: `Not visited ${periodText}`, kind: "retailers", retailers: staleRetailers })}
            />
    ) },
    { id: "success-rate", label: "Success rate", el: (
              <StatCard
              label="Success rate"
              value={`${success.successRate}%`}
              icon={<Target />}
              trend={trendOf(success.successRate, successPrev.successRate, { suffix: "pt" })}
              trendCaption="vs previous period"
              caption={`${success.successful.length} of ${success.total} visits · ${periodText}`}
              onClick={drillInto({ title: `Successful visits ${periodText}`, kind: "visits", visits: success.successful })}
            />
    ) },
    { id: "satisfactory", label: "Satisfaction level", el: (
              <StatCard
              label="Satisfaction level"
              value={`${success.satisfactionLevel}%`}
              icon={<ThumbsUp />}
              trend={trendOf(success.satisfactionLevel, successPrev.satisfactionLevel, { suffix: "pt" })}
              trendCaption="vs previous period"
              caption={`${success.satisfactory.length} of ${success.total} visits · ${periodText}`}
              onClick={drillInto({ title: `Satisfactory visits ${periodText}`, kind: "visits", visits: success.satisfactory })}
            />
    ) },
    { id: "not-met-visit-again", label: "Not Met / Visit Again", el: (
              <StatCard
              label="Not Met / Visit Again"
              value={notMet.length}
              icon={<Repeat2 />}
              trend={trendOf(notMet.length, notMetPrev.length)}
              trendCaption="vs previous period"
              goodDirection="down"
              onClick={drillInto({ title: `Not Met / Visit Again ${periodText}`, kind: "visits", visits: notMet })}
            />
    ) },
  ];

  const [adjustOpen, setAdjustOpen] = useState(false);

  // Cards a Super User has not hidden from this user.
  const hiddenCards = visibilityFor(currentUser?.id).cards;
  const offeredCards = dashboardCards.filter((c) => !hiddenCards.includes(c.id));
  const allCardIds = offeredCards.map((c) => c.id);
  const pickedIds = (pickedCards ?? allCardIds).filter((id) => allCardIds.includes(id));
  // The saved positions first; cards added since then follow in their usual order.
  const orderedCards = [
    ...cardOrder.flatMap((id) => offeredCards.filter((c) => c.id === id)),
    ...offeredCards.filter((c) => !cardOrder.includes(c.id)),
  ];
  const shownCards = !canAdjust ? offeredCards : pickMode ? orderedCards.filter((c) => pickedIds.includes(c.id)) : orderedCards;
  const togglePicked = (id: string) =>
    savePickPref(true, pickedIds.includes(id) ? pickedIds.filter((x) => x !== id) : [...pickedIds, id]);

  return (
    <div className="space-y-3 sm:space-y-4 pt-1.5 sm:pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base sm:text-lg font-semibold">
          {greetingFor(new Date())}{currentUser?.name ? `, ${currentUser.name}` : settings.salesmanName ? `, ${settings.salesmanName}` : ""} 👋
        </h2>
        <div className="ml-auto flex shrink-0 items-center gap-2">
        {canCreateVisit && (
          <Dialog open={newVisitOpen} onOpenChange={setNewVisitOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="h-9 rounded-full text-xs font-bold"><Plus className="w-4 h-4 mr-1" /> New Visit</Button>
            </DialogTrigger>
            {newVisitOpen && (
              <VisitDialog retailers={retailers} canCreate={canCreateVisit} onSaved={() => { onVisitSaved(); setNewVisitOpen(false); }} />
            )}
          </Dialog>
        )}
        {canAdjust && (
        <button
          type="button"
          onClick={() => setAdjustOpen((o) => !o)}
          aria-expanded={adjustOpen}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border bg-card px-3 text-xs font-medium transition hover:bg-muted"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Adjust View
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${adjustOpen ? "rotate-180" : ""}`} />
        </button>
        )}
        </div>
      </div>

      {canAdjust && adjustOpen && (
        <AdjustViewPanel
          cards={orderedCards.map((c) => ({ id: c.id, label: c.label }))}
          onReorder={(order) => savePickPref(pickMode, pickedCards, order)}
          pickMode={pickMode}
          pickedIds={pickedIds}
          onPickMode={(on) => savePickPref(on, pickedCards)}
          onPick={togglePicked}
          onPickAll={() => savePickPref(true, allCardIds)}
          onPickNone={() => savePickPref(true, [])}
          showReports={allowed("module.reports")}
          reportShown={reportShown}
          chartViews={chartViews}
          range={range}
          salesmen={salesmen}
          selectedSalesmen={activeSalesmen}
          onToggleSalesman={salesmanFilter.toggle}
          onClearSalesmen={salesmanFilter.clear}
          onDone={() => setAdjustOpen(false)}
        />
      )}
      <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
        {shownCards.map((c) => (
          <Fragment key={c.id}>{c.el}</Fragment>
        ))}
      </div>

      {allowed("module.reports") && (
        <ReportsPanels
          visits={visits}
          retailers={retailers}
          salesmen={salesmen}
          views={chartViews.views}
          from={range.from}
          to={range.to}
          selectedSalesmen={activeSalesmen}
          shown={reportShown}
          canExport={canExport}
          onChangePeriod={canAdjust ? () => { setAdjustOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); } : undefined}
          onIncludeToday={() => range.onToChange(appDateKey())}
          onAllSalesmen={salesmanFilter.clear}
        />
      )}

      <RecentVisitsSection
        visits={periodVisits}
        until={range.to < today ? range.to : today}
        periodText={periodText}
        retailers={retailers}
        days={settings.recentVisitsDays ?? 3}
        limit={settings.recentVisitsLimit ?? 30}
      />

      <Dialog open={!!drill} onOpenChange={(o) => !o && setDrill(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{drill?.title}</DialogTitle>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto">
            {drill?.kind === "visits" ? (
              (drill.visits ?? []).length === 0 ? (
                <EmptyHint text="No entries behind this count yet." />
              ) : (
                <ul className="divide-y">
                  {[...(drill.visits ?? [])].sort((a, b) => b.date.localeCompare(a.date)).map((v) => {
                    const r = retailers.find((x) => x.id === v.retailerId);
                    return (
                      <li key={v.id} className="py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate">{r?.name ?? "Unknown retailer"}</div>
                            <div className="text-[0.6875rem] text-muted-foreground">
                              {formatAppDateTime(v.date)} · {v.salesman || "—"}
                            </div>
                            {v.purpose && <div className="text-[0.6875rem] mt-0.5">{v.purpose}</div>}
                          </div>
                          <OutcomeBadge outcome={v.outcome} />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : drill?.kind === "places" ? (
              <div className="space-y-3">
                {[
                  { title: "Cities", rows: places.cities.map((name) => ({ name, cities: "" })) },
                  { title: "Areas", rows: places.areas },
                ].map((list) => (
                  <section key={list.title}>
                    <h4 className="sticky top-0 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary backdrop-blur">
                      {list.title} ({list.rows.length})
                    </h4>
                    {list.rows.length === 0 ? (
                      <EmptyHint text={`No ${list.title.toLowerCase()} visited in this period.`} />
                    ) : (
                      <ol className="divide-y">
                        {list.rows.map((row, i) => (
                          <li key={row.name} className="flex items-baseline gap-2 px-1 py-2 text-sm">
                            <span className="min-w-6 text-right text-[0.6875rem] tabular-nums text-muted-foreground">{i + 1}.</span>
                            <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                            {row.cities && <span className="max-w-[45%] truncate text-[0.6875rem] text-muted-foreground">{row.cities}</span>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                ))}
              </div>
            ) : (drill?.retailers ?? []).length === 0 ? (
              <EmptyHint text="No retailers added yet." />
            ) : (
              <ul className="divide-y">
                {[...(drill?.retailers ?? [])].sort((a, b) => a.name.localeCompare(b.name)).map((r) => (
                  <li key={r.id} className="py-2.5">
                    <div className="text-sm font-medium truncate">{r.name}</div>
                    <div className="text-[0.6875rem] text-muted-foreground truncate">
                      {[r.owner, r.city, r.phone].filter(Boolean).join(" · ") || "—"}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** One line per visit on desktop; three short lines on a phone. */
const RECENT_ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_6.5rem_minmax(0,1fr)_minmax(0,1fr)_9.5rem]";

const RECENT_SALESMEN_KEY = "ov_recent_salesmen";

function RecentVisitsSection({
  visits,
  retailers,
  days,
  limit,
  until,
  periodText,
}: {
  /** Visits of the picked date range and salesmen. */
  visits: Visit[];
  /** Last day the list counts back from: the end of the picked range, or today if that is earlier. */
  until: string;
  periodText: string;
  retailers: Retailer[];
  days: number;
  limit: number;
}) {
  const [open, setOpen] = useState(true);
  const [visibleCount, setVisibleCount] = useState(10);

  const windowed = useMemo(() => {
    const first = addDaysToDateKey(until, -(days - 1));
    return visits
      .filter((v) => appDateKey(v.date) >= first && appDateKey(v.date) <= until)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit);
  }, [visits, days, limit, until]);

  // Offer only the salesmen who actually have visits in this list.
  const nameOf = (v: Visit) => v.salesman || "Unassigned";
  const names = Array.from(new Set(windowed.map(nameOf))).sort((a, b) => a.localeCompare(b));
  const [picked, setPicked] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(RECENT_SALESMEN_KEY) || "[]") as unknown;
      return Array.isArray(saved) ? saved.filter((n): n is string => typeof n === "string") : [];
    } catch {
      return [];
    }
  });
  const activeNames = picked.filter((n) => names.includes(n));
  const choose = (next: string[]) => {
    setPicked(next);
    setVisibleCount(10);
    try {
      localStorage.setItem(RECENT_SALESMEN_KEY, JSON.stringify(next));
    } catch {
      /* the choice just won't be remembered */
    }
  };
  const filtered = activeNames.length ? windowed.filter((v) => activeNames.includes(nameOf(v))) : windowed;

  const shown = filtered.slice(0, visibleCount);
  const canLoadMore = visibleCount < filtered.length;

  return (
    <div className="bg-card rounded-2xl border overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 p-3 sm:p-4 text-left transition-colors hover:bg-muted/40"
      >
        <div>
          <h3 className="font-semibold text-sm">Recent visits</h3>
          <p className="text-[0.625rem] text-muted-foreground mt-0.5">
            Last {days} day{days === 1 ? "" : "s"} of {periodText} · up to {limit}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{filtered.length}</Badge>
          <ChevronsUpDown className="w-4 h-4 shrink-0 text-muted-foreground" />
        </div>
      </button>
      {open && (
        <div className="px-3 sm:px-4 pb-3 sm:pb-4 -mt-1">
          {names.length > 0 && (
            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border bg-background px-3 text-xs font-medium hover:bg-muted">
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      Select Salesmen: {activeNames.length === 0 ? "All" : activeNames.length === 1 ? activeNames[0] : `${activeNames.length} selected`}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-60 p-2">
                  <ul className="max-h-60 overflow-y-auto">
                    {names.map((name) => (
                      <li key={name}>
                        <label className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm hover:bg-muted">
                          <Checkbox
                            checked={activeNames.includes(name)}
                            onCheckedChange={() => choose(activeNames.includes(name) ? activeNames.filter((n) => n !== name) : [...activeNames, name])}
                          />
                          <span className="min-w-0 flex-1 truncate">{name}</span>
                          <span className="text-[0.6875rem] tabular-nums text-muted-foreground">{windowed.filter((v) => nameOf(v) === name).length}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <Button size="sm" variant="ghost" className="mt-1 h-7 w-full text-xs" disabled={activeNames.length === 0} onClick={() => choose([])}>
                    Show all
                  </Button>
                </PopoverContent>
              </Popover>
              <span className="text-[0.625rem] text-muted-foreground">Narrows this list further.</span>
            </div>
          )}
          {shown.length === 0 ? (
            <EmptyHint text="No visits logged in this window yet." />
          ) : (
            <>
              <div className={`${RECENT_ROW} hidden border-b py-1.5 text-[0.6875rem] font-medium text-muted-foreground lg:grid`}>
                <span>Shop</span>
                <span>City · Area</span>
                <span>Date</span>
                <span>Salesman</span>
                <span>Purpose</span>
                <span>Outcome</span>
              </div>
              <ul className="divide-y">
                {shown.map((v) => {
                  const r = retailers.find((x) => x.id === v.retailerId);
                  return (
                    <li key={v.id} className={`${RECENT_ROW} py-2.5`}>
                      <div className="order-1 truncate text-sm font-medium">{r?.name ?? "Unknown retailer"}</div>
                      <span className="order-2 justify-self-end lg:order-6 lg:justify-self-start">
                        <OutcomeBadge outcome={v.outcome} />
                      </span>
                      <PlaceText city={visitCity(v, r)} area={visitArea(v, r)} className="order-3 col-span-2 lg:order-2 lg:col-span-1" />
                      <div className="order-4 col-span-2 flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted-foreground lg:contents">
                        <span className="shrink-0 lg:order-3">{formatAppDate(v.date)}</span>
                        <span className="lg:hidden">·</span>
                        <span className="truncate lg:order-4">{v.salesman || "Unassigned"}</span>
                        <span className="lg:hidden">·</span>
                        <span className="truncate lg:order-5">{v.purpose || "Visit"}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {canLoadMore && (
                <div className="pt-3 text-center">
                  <Button variant="outline" size="sm" onClick={() => setVisibleCount((c) => Math.min(c + 10, filtered.length))}>
                    Show more ({filtered.length - visibleCount} left)
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

type Trend = { direction: "up" | "down" | "flat"; label: string };

function trendOf(current: number, previous: number, opts?: { suffix?: string }): Trend {
  const diff = current - previous;
  const suffix = opts?.suffix ? opts.suffix : "";
  if (diff === 0) return { direction: "flat", label: `0${suffix}` };
  const sign = diff > 0 ? "+" : "";
  return { direction: diff > 0 ? "up" : "down", label: `${sign}${diff}${suffix}` };
}

function StatCard({
  label,
  value,
  icon,
  accent,
  trend,
  trendCaption,
  /** Which trend direction should read as "good" (green). Defaults to "up" — pass "down" for metrics like complaints where fewer is better. */
  goodDirection = "up",
  caption,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
  /** Optional accent tint for the icon + value (e.g. "orange" for attention-needed metrics). */
  accent?: "orange";
  /** One trend pill, or several when the card shows several numbers (same order). */
  trend?: Trend | Trend[];
  trendCaption?: string;
  goodDirection?: "up" | "down";
  caption?: string;
  onClick?: () => void;
}) {
  const trends = trend ? (Array.isArray(trend) ? trend : [trend]) : [];
  const isOrange = accent === "orange";
  const theme = getTheme(accessStore.getCurrentUserId());
  const iconPack = getIconPack(theme.iconPack);
  const iconChipClass = theme.iconPackEnabled ? iconPack.chipClass : "rounded-lg bg-primary/10 text-primary";
  const Tile = onClick ? "button" : "div";
  return (
    <Tile
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={`flex flex-col items-center text-center rounded-xl border bg-card p-2 sm:p-3 ${onClick ? "transition active:scale-[0.98] hover:shadow-sm" : ""}`}
    >
      {icon && (
        <span
          className={`flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center [&>svg]:w-3.5 [&>svg]:h-3.5 sm:[&>svg]:w-4 sm:[&>svg]:h-4 ${
            isOrange ? "rounded-md sm:rounded-lg bg-orange-100 text-orange-600 dark:bg-orange-950 dark:text-orange-400" : iconChipClass
          }`}
        >
          {icon}
        </span>
      )}
      <div
        className={`text-lg sm:text-2xl md:text-3xl font-bold tabular-nums mt-1 sm:mt-2 leading-none ${
          isOrange ? "text-orange-600 dark:text-orange-400" : ""
        }`}
      >
        {value}
      </div>
      <div className="text-[0.625rem] sm:text-xs leading-tight mt-1 text-muted-foreground line-clamp-2">{label}</div>
      {trends.length > 0 && (
        <span className="mt-1 flex flex-wrap items-center justify-center gap-1 sm:mt-1.5">
          {trends.map((t, i) => (
            <span
              key={i}
              className={`inline-flex items-center gap-0.5 rounded-full px-1 sm:px-1.5 py-0.5 text-[0.5rem] sm:text-[0.625rem] font-medium ${
                t.direction === "flat"
                  ? "bg-muted text-muted-foreground"
                  : t.direction === goodDirection
                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
              }`}
              title={trendCaption}
            >
              {t.direction === "up" ? (
                <TrendingUp className="w-2 h-2 sm:w-3 sm:h-3" />
              ) : t.direction === "down" ? (
                <TrendingDown className="w-2 h-2 sm:w-3 sm:h-3" />
              ) : (
                <Minus className="w-2 h-2 sm:w-3 sm:h-3" />
              )}
              {t.label}
            </span>
          ))}
        </span>
      )}
      {caption && (
        <div className="text-[0.5rem] sm:text-[0.625rem] leading-tight mt-1 text-muted-foreground/80 line-clamp-2">{caption}</div>
      )}
    </Tile>
  );
}


const OUTCOME_COLORS: Record<Outcome, string> = {
  Satisfactory: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  Successful: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  "Not Interested": "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  "Meeting unsuccessful": "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  "Not Met": "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  Complaints: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  "Linked to Other Company": "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  Other: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
};

const STATUS_COLORS: Record<VisitStatus, string> = {
  Visited: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  Holiday: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
};

function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  return <span className={`text-[0.625rem] px-2 py-1 rounded-full font-medium ${OUTCOME_COLORS[outcome]}`}>{statusLabel(outcome)}</span>;
}

function StatusBadge({ status }: { status: VisitStatus }) {
  return <span className={`text-[0.625rem] px-2 py-1 rounded-full font-medium ${STATUS_COLORS[status]}`}>{status}</span>;
}

const CATEGORY_COLORS: Record<ShopCategory, string> = {
  "A+": "bg-amber-100 text-amber-800 ring-1 ring-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-800",
  A: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  B: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  C: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

function CategoryBadge({ category }: { category: ShopCategory }) {
  return (
    <span className={`text-[0.625rem] px-1.5 py-0.5 rounded-full font-semibold ${CATEGORY_COLORS[category]}`}>
      {category}
    </span>
  );
}

function EmptyHint({ text }: { text: string }) {
  return <p className="text-sm text-muted-foreground py-6 text-center">{text}</p>;
}

/* ---------------- Shared CSV export (column picker) ---------------- */
const VISIT_EXPORT_COLUMNS: { key: string; label: string; get: (v: Visit, r?: Retailer) => string }[] = [
  { key: "date", label: "Date", get: (v) => formatAppDateTime(v.date) },
  { key: "retailer", label: "Retailer", get: (_v, r) => r?.name ?? "" },
  { key: "city", label: "City", get: (v, r) => v.city || r?.city || "" },
  { key: "area", label: "Area", get: (v, r) => v.area || r?.area || "" },
  { key: "salesman", label: "Salesman", get: (v) => v.salesman ?? "" },
  { key: "purpose", label: "Purpose", get: (v) => v.purpose ?? "" },
  { key: "visitStatus", label: "Visit Status", get: (v) => v.visitStatus ?? "" },
  { key: "outcome", label: "Outcome", get: (v) => statusLabel(v.outcome ?? "") },
  { key: "activity", label: "Activity", get: (v) => v.activity ?? "" },
  { key: "notes", label: "Notes", get: (v) => v.notes ?? "" },
];

function ExportCsvDialog({
  visits: allVisits,
  retailers,
  filenameHint,
  defaultFrom = "",
  defaultTo = "",
}: {
  visits: Visit[];
  retailers: Retailer[];
  filenameHint?: string;
  /** Starting date range (yyyy-mm-dd) shown in the dialog; blank = no limit. */
  defaultFrom?: string;
  defaultTo?: string;
}) {
  const [open, setOpen] = useState(false);
  const [cols, setCols] = useState<string[]>(VISIT_EXPORT_COLUMNS.map((c) => c.key));
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const allSelected = cols.length === VISIT_EXPORT_COLUMNS.length;
  const badRange = !!from && !!to && from > to;

  // Each time the dialog opens, start from the caller's range again.
  useEffect(() => {
    if (open) { setFrom(defaultFrom); setTo(defaultTo); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const visits = useMemo(
    () =>
      allVisits.filter((v) => {
        const day = appDateKey(v.date);
        return (!from || day >= from) && (!to || day <= to);
      }),
    [allVisits, from, to]
  );

  const toggle = (key: string) =>
    setCols((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const doExport = () => {
    const active = VISIT_EXPORT_COLUMNS.filter((c) => cols.includes(c.key));
    const esc = (s: string) => `"${(s || "").replace(/"/g, '""')}"`;
    const header = active.map((c) => esc(c.label)).join(",");
    const rows = visits.map((v) => {
      const r = retailers.find((x) => x.id === v.retailerId);
      return active.map((c) => esc(c.get(v, r))).join(",");
    });
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const suffix = from || to ? `${from || "start"}_to_${to || "today"}` : filenameHint;
    a.download = `visits-export${suffix ? `-${suffix}` : ""}.csv`;
    a.click();
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" disabled={!allVisits.length}>
          <Download className="w-4 h-4 mr-1" /> Export CSV
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Export visits to CSV</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="rounded-lg border p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Date range</span>
              {(from || to) && (
                <button type="button" className="text-[0.625rem] underline text-muted-foreground" onClick={() => { setFrom(""); setTo(""); }}>
                  Any date
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="From"><Input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></Field>
              <Field label="To"><Input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
            </div>
            {badRange && <p className="text-[0.6875rem] text-destructive">"From" must be on or before "To".</p>}
          </div>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">{visits.length} visit{visits.length === 1 ? "" : "s"} will be exported</p>
            <button
              type="button"
              className="text-[0.625rem] underline text-muted-foreground shrink-0"
              onClick={() => setCols(allSelected ? [] : VISIT_EXPORT_COLUMNS.map((c) => c.key))}
            >
              {allSelected ? "Deselect all" : "Select all"}
            </button>
          </div>
          <div className="rounded-lg border p-2 space-y-0.5 max-h-64 overflow-y-auto">
            {VISIT_EXPORT_COLUMNS.map((c) => (
              <label key={c.key} className="flex items-center gap-2 text-sm py-1.5 px-1 rounded cursor-pointer hover:bg-muted/50">
                <Checkbox checked={cols.includes(c.key)} onCheckedChange={() => toggle(c.key)} />
                {c.label}
              </label>
            ))}
          </div>
        </div>
        <DialogFooter>
          <Button size="sm" className="w-full" onClick={doExport} disabled={cols.length === 0 || visits.length === 0 || badRange}>
            <Download className="w-4 h-4 mr-1" /> Export {visits.length} visit{visits.length === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const AVATAR_TONES = [
  "bg-primary/10 text-primary",
  "bg-aqua/15 text-aqua",
  "bg-maroon/10 text-maroon",
  "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  "bg-amber-500/10 text-amber-600 dark:text-amber-400",
];

function toneFor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function InitialAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${toneFor(name)} ${className ?? "h-10 w-10 text-sm"}`}
    >
      {initialsOf(name)}
    </span>
  );
}

/* ---------------- Visit Log ---------------- */
type VisitGroupBy = "none" | "city" | "date" | "salesman" | "outcome";

function VisitLog({
  visits,
  retailers,
  refresh,
  visitCounts,
  countPeriodLabel,
  canDelete,
  canExport,
}: {
  /** Visits already narrowed by the Visits tab's salesman and date-range filters. */
  visits: Visit[];
  retailers: Retailer[];
  refresh: () => void;
  /** Visits per shop inside the selected date range, shown on every visit row. */
  visitCounts: Map<string, number>;
  /** Short description of the selected date range, e.g. "this month". */
  countPeriodLabel: string;
  canDelete: boolean;
  canExport: boolean;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest" | "retailer" | "salesman">("newest");
  const [groupBy, setGroupBy] = useState<VisitGroupBy>("date");
  // Groups start expanded; this holds the ones the user has folded away.
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);

  const retailerById = useMemo(() => new Map(retailers.map((r) => [r.id, r])), [retailers]);

  const sorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const nameOf = (v: Visit) => retailerById.get(v.retailerId)?.name ?? "";
    let list = visits.filter((v) => {
      if (!q) return true;
      const r = retailerById.get(v.retailerId);
      return [nameOf(v), v.salesman, v.purpose, v.notes, statusLabel(v.outcome), v.visitStatus, visitCity(v, r), visitArea(v, r)]
        .filter(Boolean)
        .some((s) => String(s).toLowerCase().includes(q));
    });
    list = [...list].sort((a, b) => {
      if (sort === "newest") return b.date.localeCompare(a.date);
      if (sort === "oldest") return a.date.localeCompare(b.date);
      if (sort === "retailer") return nameOf(a).localeCompare(nameOf(b));
      return (a.salesman || "").localeCompare(b.salesman || "");
    });
    return list;
  }, [visits, retailerById, query, sort]);

  const groups = useMemo(() => {
    if (groupBy === "none") return null;
    const keyOf = (v: Visit): string => {
      if (groupBy === "date") return appDateKey(v.date);
      if (groupBy === "salesman") return v.salesman || "Unassigned";
      if (groupBy === "outcome") return v.outcome;
      return visitCity(v, retailerById.get(v.retailerId)) || "Unknown city";
    };
    const map = new Map<string, Visit[]>();
    sorted.forEach((v) => {
      const k = keyOf(v);
      const list = map.get(k) || [];
      list.push(v);
      map.set(k, list);
    });
    const entries = Array.from(map.entries());
    if (groupBy === "date") entries.sort((a, b) => (sort === "oldest" ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0])));
    else if (groupBy === "outcome") entries.sort((a, b) => OUTCOMES.indexOf(a[0] as Outcome) - OUTCOMES.indexOf(b[0] as Outcome));
    else entries.sort((a, b) => a[0].localeCompare(b[0]));
    return entries.map(([key, items]) => ({
      key,
      label: groupBy === "date" ? new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : groupBy === "outcome" ? statusLabel(key) : key,
      items,
    }));
  }, [sorted, groupBy, retailerById, sort]);

  const toggleGroup = (k: string) =>
    setCollapsedGroups((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const remove = (id: string) => {
    if (!canDelete) {
      toast.error("You don't have permission to delete visits");
      return;
    }
    if (!confirm("Delete this visit?")) return;
    store.setVisits(store.getVisits().filter((v) => v.id !== id));
    refresh();
  };

  const renderVisitRow = (v: Visit) => (
    <li key={v.id} className="px-3 py-2 transition-colors hover:bg-muted/40">
      <VisitRowContent
        v={v}
        r={retailerById.get(v.retailerId)}
        onDelete={() => remove(v.id)}
        canDelete={canDelete}
        count={visitCounts.get(v.retailerId)}
        countPeriodLabel={countPeriodLabel}
        timeOnly={groupBy === "date"}
      />
    </li>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shop, salesman, purpose, area"
            aria-label="Search visits"
            className="pl-9 h-9"
          />
        </div>
        <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
          <SelectTrigger className="h-9 w-auto gap-1 text-xs" aria-label="Sort visits"><ArrowUpDown className="w-3.5 h-3.5" /><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
            <SelectItem value="retailer">Shop A–Z</SelectItem>
            <SelectItem value="salesman">Salesman A–Z</SelectItem>
          </SelectContent>
        </Select>
        <Select value={groupBy} onValueChange={(v) => { setGroupBy(v as VisitGroupBy); setCollapsedGroups([]); }}>
          <SelectTrigger className="h-9 w-auto gap-1 text-xs" aria-label="Group visits"><Building2 className="w-3.5 h-3.5" /><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="date">By day</SelectItem>
            <SelectItem value="city">By city</SelectItem>
            <SelectItem value="salesman">By salesman</SelectItem>
            <SelectItem value="outcome">By outcome</SelectItem>
            <SelectItem value="none">No grouping</SelectItem>
          </SelectContent>
        </Select>
        {canExport && <ExportCsvDialog visits={sorted} retailers={retailers} filenameHint="log" />}
      </div>

      {sorted.length === 0 ? (
        <div className="bg-card rounded-xl border p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <ClipboardList className="w-6 h-6 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">No visits found</p>
          <p className="text-xs text-muted-foreground mt-1">Try a wider date range or salesman selection, or tap "New visit" above.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className={`${historyRowGrid(groupBy === "date")} hidden border-b bg-muted/40 px-3 py-1.5 text-[0.6875rem] font-medium text-muted-foreground lg:grid`}>
            <span>Shop</span>
            <span>City · Area</span>
            <span>{groupBy === "date" ? "Time" : "Date"}</span>
            <span>Salesman</span>
            <span>Purpose</span>
            <span>Outcome</span>
            <span className="justify-self-end">Shop visits</span>
          </div>
          {groups ? (
            groups.map((g) => {
              const isOpen = !collapsedGroups.includes(g.key);
              return (
                <section key={g.key} className="border-b last:border-b-0">
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.key)}
                    aria-expanded={isOpen}
                    className="flex min-h-9 w-full items-center justify-between gap-2 bg-muted/30 px-3 py-1.5 text-left transition-colors hover:bg-muted/60"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? "" : "-rotate-90"}`} />
                      <span className="truncate text-xs font-semibold">{g.label}</span>
                    </span>
                    <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted-foreground">
                      {g.items.length} visit{g.items.length === 1 ? "" : "s"}
                    </span>
                  </button>
                  {isOpen && <ul className="divide-y border-t">{g.items.map(renderVisitRow)}</ul>}
                </section>
              );
            })
          ) : (
            <ul className="divide-y">{sorted.map(renderVisitRow)}</ul>
          )}
        </div>
      )}

      {sorted.length > 0 && (
        <p className="text-[0.6875rem] text-muted-foreground">
          {sorted.length} visit{sorted.length === 1 ? "" : "s"} {countPeriodLabel} · the count on each row is that shop's visits {countPeriodLabel}
        </p>
      )}
    </div>
  );
}

/** Column widths shared by the History header and its rows on desktop. */
function historyRowGrid(timeOnly?: boolean) {
  return `grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 ${
    timeOnly
      ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_4.5rem_minmax(0,1fr)_minmax(0,1fr)_9.5rem_7rem]"
      : "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.5fr)_8.5rem_minmax(0,1fr)_minmax(0,1fr)_9.5rem_7rem]"
  }`;
}

function VisitRowContent({
  v,
  r,
  onDelete,
  canDelete,
  count,
  countPeriodLabel,
  timeOnly,
}: {
  v: Visit;
  r?: Retailer;
  onDelete: () => void;
  canDelete: boolean;
  /** How many times this shop was visited in the selected date range. */
  count?: number;
  countPeriodLabel?: string;
  /** Rows under a day heading only need the time. */
  timeOnly?: boolean;
}) {
  const time = formatAppTime(v.date);
  const when = timeOnly ? time : `${formatAppDate(v.date, { day: "numeric", month: "short", year: "numeric" })}, ${time}`;
  return (
    <div className={historyRowGrid(timeOnly)}>
      <div className="order-1 flex min-w-0 items-center gap-1.5">
        <span className="truncate text-sm font-medium">{r?.name ?? "Unknown shop"}</span>
        {v.visitStatus !== "Visited" && <StatusBadge status={v.visitStatus} />}
      </div>
      <div className="order-2 flex shrink-0 items-center gap-1 justify-self-end lg:order-7">
        {count !== undefined && (
          <span
            className="inline-flex items-center gap-1 rounded-full border bg-background px-2 py-0.5 text-[0.6875rem] tabular-nums text-muted-foreground"
            title={`This shop was visited ${count} time${count === 1 ? "" : "s"} ${countPeriodLabel ?? ""}`.trim()}
          >
            <Repeat2 className="w-3 h-3" />
            <span className="font-semibold text-foreground">{count}</span>
            <span className="hidden sm:inline">visit{count === 1 ? "" : "s"}</span>
          </span>
        )}
        {canDelete && (
          <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={onDelete} aria-label="Delete visit">
            <Trash2 className="w-4 h-4 text-muted-foreground" />
          </Button>
        )}
      </div>
      <PlaceText city={visitCity(v, r)} area={visitArea(v, r)} className="order-3 col-span-2 lg:order-2 lg:col-span-1" />
      <div className="order-4 col-span-2 flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted-foreground lg:contents">
        <span className="shrink-0 lg:order-6">
          <OutcomeBadge outcome={v.outcome} />
        </span>
        <span className="shrink-0 lg:order-3">{when}</span>
        <span className="lg:hidden">·</span>
        <span className="truncate lg:order-4">{v.salesman || "Unassigned"}</span>
        <span className="lg:hidden">·</span>
        <span className="truncate lg:order-5">{v.purpose || "Visit"}</span>
      </div>
      {v.notes && <div className="order-8 col-span-full line-clamp-1 text-[0.6875rem] text-muted-foreground/80">{v.notes}</div>}
    </div>
  );
}

function todayISODate() {
  return appDateKey();
}

function VisitDialog({
  retailers,
  onSaved,
  canCreate,
  presetRetailer,
}: {
  retailers: Retailer[];
  onSaved: () => void;
  canCreate: boolean;
  presetRetailer?: Retailer;
}) {
  const [retailerId, setRetailerId] = useState(presetRetailer?.id ?? "");
  // Empty means "today": the field then shows today, and the visit takes the day it is saved.
  const [date, setDate] = useState("");
  const [missing, setMissing] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [resultsOpen, setResultsOpen] = useState(false);
  const [sort, setSort] = useState<"az" | "area">("az");
  const [purpose, setPurpose] = useState<string>("");
  const [otherPurpose, setOtherPurpose] = useState("");
  const [area, setArea] = useState(() => presetRetailer?.area || (presetRetailer ? areasFromVisits(store.getVisits()).get(presetRetailer.id)?.[0] : "") || "");
  const [city, setCity] = useState(presetRetailer?.city ?? "");
  const [outcome, setOutcome] = useState<Outcome | "">("");
  const [outcomeReason, setOutcomeReason] = useState("");
  const [notes, setNotes] = useState("");
  const [askNewConnect, setAskNewConnect] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const me = accessStore.getUsers().find((u) => u.id === accessStore.getCurrentUserId()) ?? null;
  const canOpenRetailers = can(me, "tab.retailers") && can(me, "module.retailers");

  const pickPurpose = (value: string) => {
    setPurpose(value);
    // Opened a moment later, so the Enter key that picked the purpose does not also press Cancel.
    if (value === "New connect") window.setTimeout(() => setAskNewConnect(true), 150);
  };

  const browseRetailers = () => {
    setAskNewConnect(false);
    closeRef.current?.click();
    window.dispatchEvent(new CustomEvent(OPEN_RETAILERS_EVENT));
  };

  const [syncVersion, setSyncVersion] = useState(0);
  useOnSync(() => setSyncVersion((v) => v + 1));
  const salesmenList = useMemo(
    () => store.getSalesmen().slice().sort((a, b) => a.name.localeCompare(b.name)),
    [syncVersion]
  );

  // Shops without an area of their own are known by the area written on their visits.
  const visitAreas = useMemo(() => areasFromVisits(store.getVisits()), [syncVersion]);
  const areaOf = (r?: Retailer) => r?.area?.trim() || (r ? visitAreas.get(r.id)?.[0] : "") || "";

  const filteredRetailers = useMemo(() => {
    const q = query.trim().toLowerCase();
    const salesmanById = new Map(salesmenList.map((s) => [s.id, s.name]));
    const list = retailers.filter((r) =>
      !q
        ? true
        : [r.name, r.owner, r.city, r.area, r.address, r.phone, salesmanById.get(r.salesmanId ?? ""), ...(visitAreas.get(r.id) ?? [])]
            .filter(Boolean)
            .some((s) => String(s).toLowerCase().includes(q))
    );
    return [...list].sort((a, b) =>
      sort === "az" ? a.name.localeCompare(b.name) : areaOf(a).localeCompare(areaOf(b)) || a.name.localeCompare(b.name)
    );
  }, [retailers, query, sort, salesmenList, visitAreas]);

  const selectedRetailer = presetRetailer ?? retailers.find((r) => r.id === retailerId);
  const salesman = selectedRetailer
    ? (salesmenList.find((s) => s.id === selectedRetailer.salesmanId)?.name ?? "Unassigned")
    : "";

  useEffect(() => {
    setArea(areaOf(selectedRetailer));
    setCity(selectedRetailer?.city ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retailerId]);

  const save = () => {
    if (!canCreate) return toast.error("You don't have permission to record visits");
    const gaps = [
      !retailerId && "Retailer",
      !purpose ? "Purpose" : purpose === "Other" && !otherPurpose.trim() && "Specify purpose",
      !outcome ? "Outcome" : outcome === "Other" && !outcomeReason.trim() && "Specify reason",
    ].filter((g): g is string => !!g);
    if (gaps.length || !outcome) return setMissing(gaps);
    const finalPurpose = purpose === "Other" ? otherPurpose.trim() : purpose;
    const p = finalPurpose.toLowerCase();
    const derivedActivity: VisitActivity = p.includes("recovery")
      ? "Recovery Visits"
      : p.includes("complaint")
        ? "Complaints Visits"
        : "Visits";
    const v: Visit = {
      id: uid(),
      date: appTimestampOnDate(date || todayISODate()),
      retailerId,
      salesman: salesman || "Unassigned",
      purpose: finalPurpose,
      city: city.trim() ? normalizeCity(city) : undefined,
      area: area.trim() || undefined,
      visitStatus: "Visited",
      activity: derivedActivity,
      outcome,
      outcomeReason: outcome === "Other" ? outcomeReason.trim() : undefined,
      notes,
      addedByUserId: accessStore.getCurrentUserId() ?? undefined,
    };
    store.setVisits([v, ...store.getVisits()]);
    // A shop with no area takes the one written here, so it can be found by area next time.
    if (area.trim() && can(me, "retailer.edit")) {
      const shops = store.getRetailers();
      const shop = shops.find((r) => r.id === retailerId);
      if (shop && !shop.area?.trim()) {
        const filled = markChanged(shop, { ...shop, area: area.trim() }, me?.name, knownAreas(shops));
        store.setRetailers(shops.map((r) => (r.id === shop.id ? filled : r)));
      }
    }
    toast.success("Visit logged");
    onSaved();
  };

  return (
    <DialogContent className="w-[calc(100%-1rem)] max-w-md max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-xl p-4 sm:p-6">
      <DialogHeader>
        <DialogTitle>{presetRetailer ? `Record visit · ${presetRetailer.name}` : "Log a visit"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <Field label="Visit date">
          <Input type="date" required value={date || todayISODate()} onChange={(e) => setDate(e.target.value)} />
        </Field>

        {presetRetailer ? (
          <Field label="Retailer *">
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
              <div className="font-medium">{presetRetailer.name}</div>
              <div className="text-[0.6875rem] text-muted-foreground">
                {[presetRetailer.area, normalizeCity(presetRetailer.city || ""), presetRetailer.category].filter(Boolean).join(" · ")}
              </div>
            </div>
          </Field>
        ) : retailers.length === 0 ? (
          <p className="text-xs text-muted-foreground">Add a retailer first in the Retailers tab.</p>
        ) : (
          <>
            <Field label="Retailer *">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-3.5 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <Input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setRetailerId("");
                    setResultsOpen(true);
                  }}
                  onFocus={() => setResultsOpen(true)}
                  onBlur={() => window.setTimeout(() => setResultsOpen(false), 150)}
                  placeholder="Type to search & select retailer..."
                  className="pl-9 h-10"
                  autoComplete="off"
                />
                {resultsOpen && (
                  <div className="absolute z-50 left-0 right-0 mt-1 max-h-52 overflow-y-auto rounded-md border bg-popover shadow-lg">
                    {filteredRetailers.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-muted-foreground">No shops match "{query.trim()}"</p>
                    ) : (
                      filteredRetailers.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setRetailerId(r.id);
                            setQuery(r.name);
                            setResultsOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-muted/60 border-b border-border/40 last:border-0"
                        >
                          <span className="font-medium">{r.name}</span>
                          <span className="block text-[0.6875rem] text-muted-foreground truncate">
                            {[areaOf(r), normalizeCity(r.city || ""), r.category, r.owner].filter(Boolean).join(" · ")}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </Field>
            <Field label="Sort list">
              <Select value={sort} onValueChange={(v) => setSort(v as typeof sort)}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="az">A – Z</SelectItem>
                  <SelectItem value="area">Area wise</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="col-span-2">
            <Field label="Salesman">
              <div className="h-9 flex items-center px-3 rounded-md border bg-muted/40 text-sm truncate">
                {salesman || "Select a retailer first"}
              </div>
            </Field>
          </div>
          <Field label="City">
            <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Lahore" />
          </Field>
          <Field label="Area">
            <Input value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Gulberg" />
          </Field>
        </div>

        <Field label="Purpose *">
          <Select value={purpose} onValueChange={pickPurpose}>
            <SelectTrigger><SelectValue placeholder="Select purpose" /></SelectTrigger>
            <SelectContent>
              {VISIT_PURPOSES.map((p) => <SelectItem key={p} value={p}>{statusLabel(p)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        {purpose === "Other" && (
          <Field label="Specify purpose">
            <Input value={otherPurpose} onChange={(e) => setOtherPurpose(e.target.value)} placeholder="Enter purpose" />
          </Field>
        )}
        <Field label="Outcome *">
          <Select value={outcome} onValueChange={(v) => setOutcome(v as Outcome)}>
            <SelectTrigger><SelectValue placeholder="Select outcome" /></SelectTrigger>
            <SelectContent>
              {OUTCOMES.map((o) => <SelectItem key={o} value={o}>{statusLabel(o)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        {outcome === "Other" && (
          <Field label="Specify reason">
            <Input value={outcomeReason} onChange={(e) => setOutcomeReason(e.target.value)} placeholder="Enter reason" />
          </Field>
        )}
        <Field label="Notes"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything worth remembering..." rows={3} /></Field>
        <p className="text-[0.6875rem] text-muted-foreground">* Compulsory</p>
      </div>
      <DialogFooter><Button onClick={save} className="w-full">Save visit</Button></DialogFooter>
      <DialogClose ref={closeRef} className="hidden" tabIndex={-1} aria-hidden />
      <AlertDialog open={missing.length > 0} onOpenChange={(open) => !open && setMissing([])}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-2xl sm:rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Compulsory fields missing</AlertDialogTitle>
            <AlertDialogDescription>Please fill these to save the visit:</AlertDialogDescription>
          </AlertDialogHeader>
          <ul className="list-disc pl-5 text-sm font-semibold">
            {missing.map((m) => <li key={m}>{m}</li>)}
          </ul>
          <AlertDialogFooter>
            <AlertDialogCancel className="mt-0">OK</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={askNewConnect} onOpenChange={setAskNewConnect}>
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-sm gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-2xl sm:rounded-2xl">
          <div aria-hidden className="h-1.5 bg-primary" />
          <div className="space-y-4 p-5">
            <AlertDialogHeader className="items-center space-y-2 text-center sm:text-center">
              <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary ring-8 ring-primary/5">
                <Store className="h-7 w-7" />
              </span>
              <AlertDialogTitle className="pt-2 text-lg font-bold">Is this really a New Connect?</AlertDialogTitle>
              <AlertDialogDescription className="text-sm leading-relaxed">If Not then please Add Retailer first</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:space-x-0">
              <AlertDialogCancel className={`mt-0 h-11 rounded-full font-semibold ${canOpenRetailers ? "" : "col-span-2"}`}>Cancel</AlertDialogCancel>
              {canOpenRetailers && (
                <Button type="button" onClick={browseRetailers} className="h-11 rounded-full font-bold">
                  <Plus className="mr-1 h-4 w-4" /> Add Retailer
                </Button>
              )}
            </AlertDialogFooter>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </DialogContent>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-aqua font-medium">{label}</Label>
      {children}
    </div>
  );
}

/* ---------------- Reports ---------------- */
type RangePreset = "weekly" | "monthly" | "quarterly" | "custom";

function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Shop id → areas written on its visits, newest visit first. */
function areasFromVisits(visits: Visit[]) {
  const areas = new Map<string, string[]>();
  [...visits]
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((v) => {
      const area = v.area?.trim();
      if (!area) return;
      const list = areas.get(v.retailerId) ?? [];
      if (!list.includes(area)) areas.set(v.retailerId, [...list, area]);
    });
  return areas;
}

/** City and area of a visit: what was recorded on the visit, otherwise the shop's own. */
function visitCity(v?: Visit, r?: Retailer) {
  return normalizeCity(v?.city || "") || normalizeCity(r?.city || "");
}

function visitArea(v?: Visit, r?: Retailer) {
  return (v?.area || r?.area || "").trim();
}

function PlaceText({ city, area, className = "" }: { city: string; area: string; className?: string }) {
  return (
    <span className={`flex min-w-0 items-center gap-1 text-[0.6875rem] text-muted-foreground ${className}`} title={`City: ${city || "not set"} · Area: ${area || "not set"}`}>
      <MapPin className="h-3 w-3 shrink-0" />
      <span className="truncate">
        <span className="font-semibold text-foreground">{city || "No city"}</span> · {area || "No area"}
      </span>
    </span>
  );
}

function CollapsibleSection({
  title,
  badge,
  subtitle,
  defaultOpen = true,
  compact = false,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  subtitle?: string;
  defaultOpen?: boolean;
  /** Tighter header and body padding for dense report cards. */
  compact?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="bg-card border rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`w-full flex items-center justify-between gap-2 text-left transition-colors hover:bg-muted/40 ${
          compact ? "px-3 py-2" : "p-3 sm:p-4"
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">{title}</h3>
            {badge !== undefined && <Badge variant="secondary" className="text-[0.625rem]">{badge}</Badge>}
          </div>
          {subtitle && <p className="text-[0.625rem] text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        <ChevronsUpDown className="w-4 h-4 shrink-0 text-muted-foreground" />
      </button>
      {open && <div className={compact ? "px-3 pb-2.5" : "px-3 sm:px-4 pb-3 sm:pb-4 -mt-1"}>{children}</div>}
    </div>
  );
}

type ChartKey = "status" | "outcome" | "city";
const CHART_KEYS: ChartKey[] = ["status", "outcome", "city"];
const DEFAULT_VIEWS: Record<ChartKey, ChartView> = {
  status: { tiles: true, bars: true, opacity: 100 },
  outcome: { tiles: true, bars: true, opacity: 100 },
  city: { tiles: true, bars: true, opacity: 100 },
};
const REPORT_VIEWS_KEY = "ov_report_chart_views";

const RANGE_KEY = "ov_report_range";
type ReportRange = { preset: RangePreset; from: string; to: string };

function presetRange(p: Exclude<RangePreset, "custom">) {
  const to = appDateKey();
  return { from: addDaysToDateKey(to, -(p === "weekly" ? 6 : p === "monthly" ? 29 : 89)), to };
}

/** Report date range (weekly / monthly / quarterly / custom), remembered on this device. */
function useReportRange(userId: string) {
  // Each user gets back the range they last picked on this device, also after signing out.
  const key = `${RANGE_KEY}_${userId}`;
  const [range, setRange] = useState<ReportRange>(() => ({ preset: "monthly", ...presetRange("monthly") }));
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key) ?? localStorage.getItem(RANGE_KEY);
      if (!raw) return setRange({ preset: "monthly", ...presetRange("monthly") });
      const saved = JSON.parse(raw) as Partial<ReportRange>;
      if (saved.preset === "weekly" || saved.preset === "monthly" || saved.preset === "quarterly") {
        setRange({ preset: saved.preset, ...presetRange(saved.preset) });
      } else if (saved.preset === "custom" && saved.from && saved.to) {
        setRange({ preset: "custom", from: saved.from, to: saved.to });
      }
    } catch {
      /* keep the monthly default */
    }
  }, [key]);
  const commit = (next: ReportRange) => {
    setRange(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* preference just won't persist */
    }
  };
  const applyPreset = (p: RangePreset) => {
    if (p !== "custom") commit({ preset: p, ...presetRange(p) });
  };
  const onFromChange = (val: string) => {
    if (!val) return;
    const f = new Date(val);
    const t = new Date(range.to);
    const maxTo = new Date(f);
    maxTo.setFullYear(maxTo.getFullYear() + 1);
    commit({ preset: "custom", from: val, to: t > maxTo ? toISODate(maxTo) : t < f ? val : range.to });
  };
  const onToChange = (val: string) => {
    if (!val) return;
    const f = new Date(range.from);
    const t = new Date(val);
    const minFrom = new Date(t);
    minFrom.setFullYear(minFrom.getFullYear() - 1);
    commit({ preset: "custom", from: f > t ? val : f < minFrom ? toISODate(minFrom) : range.from, to: val });
  };
  const live = range.preset === "custom" ? range : { preset: range.preset, ...presetRange(range.preset) };
  return { ...live, applyPreset, onFromChange, onToChange };
}

const SALESMEN_KEY = "ov_report_salesmen";

/** Which salesmen the reports are limited to (none = all), remembered on this device. */
function useSalesmanFilter(userId: string) {
  const key = `${SALESMEN_KEY}_${userId}`;
  const [selected, setSelected] = useState<string[]>([]);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key) ?? localStorage.getItem(SALESMEN_KEY);
      const saved = raw ? (JSON.parse(raw) as unknown) : null;
      if (Array.isArray(saved)) setSelected(saved.filter((n): n is string => typeof n === "string"));
    } catch {
      /* start with all salesmen */
    }
  }, [key]);
  const commit = (next: string[]) => {
    setSelected(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* preference just won't persist */
    }
  };
  const toggle = (name: string) => commit(selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name]);
  const clear = () => commit([]);
  return { selected, toggle, clear };
}

/** Which chart views (tiles / bars) and how much colour opacity each report card uses; kept on this device. */
function useChartViews() {
  const [views, setViews] = useState<Record<ChartKey, ChartView>>(DEFAULT_VIEWS);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(REPORT_VIEWS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Record<ChartKey, Partial<ChartView>>>;
        // Merge per card so choices saved before opacity (or a newer card) existed still get a default.
        setViews(
          Object.fromEntries(
            CHART_KEYS.map((k) => {
              const v = { ...DEFAULT_VIEWS[k], ...saved[k] };
              return [k, { ...v, opacity: Math.min(100, Math.max(MIN_OPACITY, Number(v.opacity) || 100)) }];
            })
          ) as Record<ChartKey, ChartView>
        );
      }
    } catch {
      /* fall back to both views on */
    }
  }, []);
  const apply = (next: Record<ChartKey, ChartView>) => {
    setViews(next);
    try {
      localStorage.setItem(REPORT_VIEWS_KEY, JSON.stringify(next));
    } catch {
      /* preference just won't persist */
    }
  };
  // A card always keeps at least one view on.
  const withView = (cur: ChartView, which: ChartToggle, on: boolean): ChartView => {
    const next = { ...cur, [which]: on };
    if (!next.tiles && !next.bars) next[which === "tiles" ? "bars" : "tiles"] = true;
    return next;
  };
  const toggleView = (chart: ChartKey, which: ChartToggle) =>
    apply({ ...views, [chart]: withView(views[chart], which, !views[chart][which]) });
  const setOpacity = (chart: ChartKey, opacity: number) => apply({ ...views, [chart]: { ...views[chart], opacity } });
  const setAllOpacity = (opacity: number) =>
    apply(Object.fromEntries(CHART_KEYS.map((k) => [k, { ...views[k], opacity }])) as Record<ChartKey, ChartView>);
  const allOpacity = Math.round(CHART_KEYS.reduce((n, k) => n + views[k].opacity, 0) / CHART_KEYS.length);
  const toggleAll = (which: ChartToggle) => {
    const on = !CHART_KEYS.every((k) => views[k][which]);
    apply(Object.fromEntries(CHART_KEYS.map((k) => [k, withView(views[k], which, on)])) as Record<ChartKey, ChartView>);
  };
  return { views, toggleView, setOpacity, setAllOpacity, allOpacity, toggleAll };
}

const CHART_LABELS: Record<ChartKey, string> = { status: "Visit Status", outcome: "Outcome", city: "City Wise" };

/** Card names four across. Tapping selects a card; in reposition mode dragging moves it. */
function CardGrid({
  cards,
  pickedIds,
  reposition,
  onPick,
  onReorder,
}: {
  cards: { id: string; label: string }[];
  pickedIds: string[];
  reposition: boolean;
  onPick: (id: string) => void;
  onReorder: (ids: string[]) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const move = (id: string, toIndex: number) => {
    const ids = cards.map((c) => c.id);
    const target = Math.max(0, Math.min(ids.length - 1, toIndex));
    if (ids.indexOf(id) === target) return;
    const next = ids.filter((x) => x !== id);
    next.splice(target, 0, id);
    onReorder(next);
  };
  // Listeners sit on the window because the dragged button itself moves around in the page.
  const latest = useRef({ cards, move });
  latest.current = { cards, move };
  useEffect(() => {
    if (!dragging) return;
    const onMove = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-card-id]");
      const over = el && gridRef.current?.contains(el) ? el.dataset.cardId : undefined;
      if (over && over !== dragging) latest.current.move(dragging, latest.current.cards.findIndex((c) => c.id === over));
    };
    const stop = () => setDragging(null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
  }, [dragging]);

  return (
    <div ref={gridRef} className="grid grid-cols-4 gap-1.5">
      {cards.map((c, index) => {
        const active = pickedIds.includes(c.id);
        return (
          <button
            key={c.id}
            data-card-id={c.id}
            type="button"
            title={c.label}
            aria-pressed={reposition ? undefined : active}
            aria-label={reposition ? `${c.label}, position ${index + 1} of ${cards.length}` : undefined}
            onClick={() => { if (!reposition) onPick(c.id); }}
            onPointerDown={(e) => { if (reposition && e.button === 0) setDragging(c.id); }}
            onKeyDown={(e) => {
              const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 } as Record<string, number>)[e.key];
              if (!reposition || !step) return;
              e.preventDefault();
              move(c.id, index + step);
            }}
            className={`flex h-11 w-full min-w-0 select-none items-center justify-center gap-1 rounded-lg border px-1 text-center text-[0.625rem] leading-tight transition sm:text-xs ${
              active ? "bg-primary text-primary-foreground border-primary" : "bg-background text-foreground border-border hover:bg-muted"
            } ${reposition ? "touch-none cursor-grab border-dashed" : ""} ${dragging === c.id ? "scale-95 cursor-grabbing opacity-70 ring-2 ring-ring" : ""}`}
          >
            {active && !reposition && <Check className="hidden h-3 w-3 shrink-0 sm:block" />}
            <span className="line-clamp-2">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** One dropdown for everything that tunes the Dashboard: cards, date range, chart views and opacity. */
function AdjustViewPanel({
  cards,
  pickMode,
  pickedIds,
  onPickMode,
  onPick,
  onPickAll,
  onPickNone,
  onReorder,
  showReports,
  reportShown,
  chartViews,
  range,
  salesmen,
  selectedSalesmen,
  onToggleSalesman,
  onClearSalesmen,
  onDone,
}: {
  cards: { id: string; label: string }[];
  pickMode: boolean;
  pickedIds: string[];
  onPickMode: (on: boolean) => void;
  onPick: (id: string) => void;
  onPickAll: () => void;
  onPickNone: () => void;
  onReorder: (ids: string[]) => void;
  showReports: boolean;
  reportShown: Record<ChartKey, boolean>;
  chartViews: ReturnType<typeof useChartViews>;
  range: ReturnType<typeof useReportRange>;
  salesmen: Salesman[];
  selectedSalesmen: string[];
  onToggleSalesman: (name: string) => void;
  onClearSalesmen: () => void;
  onDone: () => void;
}) {
  const { views, toggleView, setOpacity, setAllOpacity, allOpacity, toggleAll } = chartViews;
  const sortedSalesmen = [...salesmen].sort((a, b) => a.name.localeCompare(b.name));
  const [reposition, setReposition] = useState(false);
  return (
    <div
      className="rounded-xl border bg-card p-3 space-y-3 shadow-sm"
      onKeyDown={(e) => { if (e.key === "Escape") onDone(); }}
    >
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold">Cards</h3>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            Show Only Selected Cards
            <Switch checked={pickMode} onCheckedChange={onPickMode} aria-label="Show only the cards I select" />
          </label>
        </div>
        <div className="flex justify-end">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
            Reposition Cards
            <Switch checked={reposition} onCheckedChange={setReposition} aria-label="Reposition cards" />
          </label>
        </div>
        {pickMode && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[0.6875rem] text-muted-foreground">{pickedIds.length} Of {cards.length} Selected</span>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onPickAll} disabled={pickedIds.length === cards.length}>Check All</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onPickNone} disabled={pickedIds.length === 0}>Uncheck All</Button>
            </div>
          </div>
        )}
        {(pickMode || reposition) && (
          <CardGrid
            cards={cards}
            pickedIds={pickMode ? pickedIds : cards.map((c) => c.id)}
            reposition={reposition}
            onPick={onPick}
            onReorder={onReorder}
          />
        )}
        {reposition && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.625rem] text-muted-foreground">Drag a card name to move it (or use arrow keys). Home follows the same order.</p>
            <Button size="sm" variant="ghost" className="h-7 shrink-0 text-xs" onClick={() => onReorder([])}>Reset order</Button>
          </div>
        )}
        {pickMode && pickedIds.length === 0 && <p className="text-[0.625rem] text-muted-foreground">No cards selected - pick at least one to see it on Home.</p>}
      </section>

      {showReports && (
        <>
          <section className="space-y-2 border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold">Salesmen</h3>
              {selectedSalesmen.length > 0 && (
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={onClearSalesmen}>Clear</Button>
              )}
            </div>
            {sortedSalesmen.length === 0 ? (
              <p className="text-xs text-muted-foreground">Add salesmen in Team › Salesmen to filter reports.</p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 min-[420px]:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                {sortedSalesmen.map((sm) => {
                  const active = selectedSalesmen.includes(sm.name);
                  return (
                    <button
                      key={sm.id}
                      type="button"
                      onClick={() => onToggleSalesman(sm.name)}
                      aria-pressed={active}
                      title={sm.name}
                      className={`flex h-10 w-full min-w-0 items-center justify-center gap-1 rounded-full border px-2 text-xs leading-tight transition ${
                        active ? "bg-primary text-primary-foreground border-primary" : "bg-background text-foreground border-border hover:bg-muted"
                      }`}
                    >
                      {active && <Check className="w-3 h-3 shrink-0" />}
                      <span className="line-clamp-2 break-words">{sm.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <p className="text-[0.625rem] text-muted-foreground">
              {selectedSalesmen.length === 0
                ? "Showing combined data for all salesmen."
                : selectedSalesmen.length === 1
                  ? `Showing data for ${selectedSalesmen[0]}.`
                  : `Showing combined data for ${selectedSalesmen.length} salesmen.`}
            </p>
          </section>

          <section className="space-y-2 border-t pt-3">
            <h3 className="text-xs font-semibold">Date Range</h3>
            <div className="grid grid-cols-3 gap-2">
              {(["weekly", "monthly", "quarterly"] as const).map((p) => (
                <Button
                  key={p}
                  size="sm"
                  variant={range.preset === p ? "default" : "outline"}
                  onClick={() => range.applyPreset(p)}
                  className="capitalize"
                >
                  {p}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="From">
                <Input type="date" value={range.from} max={range.to} onChange={(e) => range.onFromChange(e.target.value)} />
              </Field>
              <Field label="To">
                <Input type="date" value={range.to} min={range.from} max={appDateKey()} onChange={(e) => range.onToChange(e.target.value)} />
              </Field>
            </div>
            <p className="text-[0.625rem] text-muted-foreground">Max range: 1 year.</p>
          </section>

          {CHART_KEYS.some((k) => reportShown[k]) && (
          <section className="space-y-2 border-t pt-3">
            <h3 className="text-xs font-semibold">Charts</h3>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="w-24 text-xs font-medium">All Charts</span>
              <OpacitySlider value={allOpacity} onChange={setAllOpacity} />
              <span className="flex items-center gap-1.5">
                <ViewChip label="Tiles" on={CHART_KEYS.every((k) => views[k].tiles)} onClick={() => toggleAll("tiles")} />
                <ViewChip label="Bars" on={CHART_KEYS.every((k) => views[k].bars)} onClick={() => toggleAll("bars")} />
              </span>
            </div>
            {CHART_KEYS.filter((k) => reportShown[k]).map((k) => (
              <div key={k} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="w-24 text-xs text-muted-foreground">{CHART_LABELS[k]}</span>
                <OpacitySlider value={views[k].opacity} onChange={(v) => setOpacity(k, v)} />
                <span className="flex items-center gap-1.5">
                  <ViewChip label="Tiles" on={views[k].tiles} onClick={() => toggleView(k, "tiles")} />
                  <ViewChip label="Bars" on={views[k].bars} onClick={() => toggleView(k, "bars")} />
                </span>
              </div>
            ))}
          </section>
          )}
        </>
      )}

      <div className="flex justify-end border-t pt-2">
        <Button size="sm" onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}

const KIND_COLORS: Record<VisitKind, string> = {
  "New connect": "bg-indigo-500",
  Engagement: "bg-teal-600",
  Complaint: "bg-rose-500",
  "Order booking": "bg-emerald-600",
  "Brand awareness": "bg-violet-500",
  Marketing: "bg-sky-600",
  Recovery: "bg-amber-500",
  "Other Reasons": "bg-fuchsia-600",
};

/** A blank or unrecognised outcome counts as "Other", never silently left out. */
const outcomeKey = (v: Visit): Outcome => ((OUTCOMES as readonly string[]).includes(v.outcome) ? v.outcome : "Other");

type SummaryPart = { label: string; hint?: string; value: number; dot: string };

/** One compact group of the City wise summary: title and total, a stacked share bar, then a part per line. */
function SummaryGroup({ title, total, parts }: { title: string; total: number; parts: SummaryPart[] }) {
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  return (
    <section aria-label={`${title} summary`} className="min-w-0 rounded-lg border bg-card px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="text-[0.6875rem] font-bold uppercase tracking-wider text-muted-foreground">{title}</h4>
        <span className="text-lg font-bold leading-none tabular-nums">{total}</span>
      </div>
      <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-muted" role="img" aria-label={parts.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {parts.map((p) => (p.value > 0 ? <div key={p.label} className={p.dot} style={{ width: `${pct(p.value)}%` }} /> : null))}
      </div>
      <ul className="mt-1.5 divide-y divide-border/60">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2 py-1">
            <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${p.dot}`} />
            <span className="min-w-0 flex-1 text-xs leading-tight">
              <span className="font-medium">{p.label}</span>
              {p.hint && <span className="block text-[0.625rem] text-muted-foreground">{p.hint}</span>}
            </span>
            <b className="text-xs tabular-nums">{p.value}</b>
            <span className="w-9 text-right text-[0.6875rem] tabular-nums text-muted-foreground">{pct(p.value)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Collapsible summary at the bottom of City wise Analysis: the Visits and Retailers totals split into their parts. */
function CitySummary({
  cityCount,
  visits,
  retailers,
  duplicateShops,
  missingShopTotal,
}: {
  cityCount: number;
  visits: { total: number; assigned: number; noCity: number; unassigned: number };
  retailers: { total: number; assigned: number; noCity: number; idle: number };
  duplicateShops: number;
  missingShopTotal: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 overflow-hidden rounded-xl border bg-muted/30">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-muted/60"
      >
        <span className="text-xs font-bold text-primary">Summary</span>
        <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </button>
      {open && (
        <div className="space-y-2 border-t p-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <SummaryGroup
              title="Visits"
              total={visits.total}
              parts={[
                { label: "Assigned Cities", hint: `${cityCount} ${cityCount === 1 ? "city" : "cities"} marked on visits`, value: visits.assigned, dot: "bg-sky-600" },
                { label: "No City Marked", value: visits.noCity, dot: "bg-amber-500" },
                { label: "Unassigned Shops", hint: "shop no longer in the list", value: visits.unassigned, dot: "bg-rose-500" },
              ]}
            />
            <SummaryGroup
              title="Retailers"
              total={retailers.total}
              parts={[
                {
                  label: "Assigned Cities",
                  hint: retailers.idle > 0 ? `incl. ${retailers.idle} in cities with no visits in this period` : undefined,
                  value: retailers.assigned,
                  dot: "bg-emerald-600",
                },
                { label: "No City Marked", value: retailers.noCity, dot: "bg-amber-500" },
              ]}
            />
          </div>
          {(duplicateShops > 0 || missingShopTotal > 0) && (
            <div className="space-y-0.5 rounded-md bg-amber-50 px-2.5 py-1.5 text-[0.6875rem] dark:bg-amber-950/30">
              {duplicateShops > 0 && <p className="text-muted-foreground">Retailers include {duplicateShops} marked duplicate.</p>}
              {missingShopTotal > 0 && (
                <p className="font-medium text-amber-800 dark:text-amber-300">
                  {missingShopTotal} visit{missingShopTotal === 1 ? " belongs" : "s belong"} to Unassigned Shops (deleted from Retailers).
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- Reports (embedded in Dashboard) ---------------- */
function ReportsPanels({
  visits,
  retailers,
  salesmen,
  views,
  from,
  to,
  selectedSalesmen,
  shown,
  canExport,
  onChangePeriod,
  onIncludeToday,
  onAllSalesmen,
}: {
  visits: Visit[];
  retailers: Retailer[];
  salesmen: Salesman[];
  views: Record<ChartKey, ChartView>;
  from: string;
  to: string;
  selectedSalesmen: string[];
  shown: Record<ChartKey, boolean>;
  canExport: boolean;
  /** Left out for users who may not use Adjust View. */
  onChangePeriod?: () => void;
  onIncludeToday: () => void;
  onAllSalesmen: () => void;
}) {
  const sortedSalesmen = useMemo(
    () => [...salesmen].sort((a, b) => a.name.localeCompare(b.name)),
    [salesmen]
  );

  // Visits for the selected salesmen across all dates: the export dialog picks its own date range.
  const salesmanVisits = useMemo(
    () => (selectedSalesmen.length > 0 ? visits.filter((v) => selectedSalesmen.includes(v.salesman)) : visits),
    [visits, selectedSalesmen]
  );

  const filtered = useMemo(
    () => filterVisitsForReport(visits, from, to, selectedSalesmen),
    [visits, from, to, selectedSalesmen]
  );

  const activityCounts = useMemo(() => {
    const retailerById = new Map(retailers.map((r) => [r.id, r]));
    const cities = new Set<string>();
    const areas = new Set<string>();
    const shops = new Set<string>();
    const kinds = Object.fromEntries(VISIT_KINDS.map((k) => [k, 0])) as Record<VisitKind, number>;
    let missingShop = 0;
    filtered.forEach((v) => {
      kinds[visitKind(v)]++;
      if (!isVisitMade(v)) return;
      const r = retailerById.get(v.retailerId);
      if (r) shops.add(r.id);
      else missingShop++;
      const city = visitCity(v, r);
      if (city) cities.add(city);
      const area = (v.area || r?.area || (r?.address || "").split(",")[0] || "").trim();
      if (area) areas.add(area.toLowerCase());
    });
    return { kinds, cities: cities.size, areas: areas.size, shops: shops.size, missingShop };
  }, [filtered, retailers]);

  const outcomeCounts = useMemo(() => {
    const acc = OUTCOMES.reduce((o, k) => { o[k] = 0; return o; }, {} as Record<Outcome, number>);
    // A blank or unrecognised outcome is counted as "Other", never silently left out.
    filtered.forEach((v) => { acc[acc[v.outcome] !== undefined ? v.outcome : "Other"]++; });
    return acc;
  }, [filtered]);

  const success = useMemo(() => successSummary(filtered), [filtered]);

  const cityReport = useMemo(() => {
    const salesmanById = new Map(salesmen.map((s) => [s.id, s.name]));
    return buildCityReport(retailers, filtered, (r) => {
      if (selectedSalesmen.length === 0) return true;
      const name = r.salesmanId ? salesmanById.get(r.salesmanId) : undefined;
      return !!name && selectedSalesmen.includes(name);
    });
  }, [filtered, retailers, salesmen, selectedSalesmen]);

  // Only cities actually marked on the visits in this date range and salesmen selection are shown,
  // so every user sees their own cities and nothing is fixed in advance.
  const cityRows: CityRow[] = useMemo(
    () =>
      Array.from(cityReport.cities)
        .filter(([, t]) => t.visits > 0)
        .map(([city, t]) => ({ city, ...t })),
    [cityReport]
  );

  // Where every shop and visit sits, so the figures always add up to the totals.
  const shownTotals = cityRows.reduce((sum, r) => ({ shops: sum.shops + r.retailers, visits: sum.visits + r.visits }), { shops: 0, visits: 0 });
  const idleCityShops = Array.from(cityReport.cities.values()).reduce((n, t) => n + (t.visits === 0 ? t.retailers : 0), 0);
  const assignedShops = shownTotals.shops + idleCityShops;

  const retailerById = useMemo(() => new Map(retailers.map((r) => [r.id, r])), [retailers]);
  const [detail, setDetail] = useState<null | { title: string; note?: string; visits: Visit[] }>(null);
  const detailBreakdown = useMemo(() => {
    const kinds = new Map<string, number>();
    const outcomes = new Map<string, number>();
    (detail?.visits ?? []).forEach((v) => {
      kinds.set(visitKind(v), (kinds.get(visitKind(v)) || 0) + 1);
      const o = outcomeKey(v);
      outcomes.set(o, (outcomes.get(o) || 0) + 1);
    });
    return { kinds: Array.from(kinds), outcomes: Array.from(outcomes) };
  }, [detail]);
  const openStatus = (label: string) => setDetail({ title: `Visit Status · ${label}`, visits: filtered.filter((v) => visitKind(v) === label) });
  const openOutcome = (label: string) => setDetail({ title: `Outcome · ${statusLabel(label)}`, visits: filtered.filter((v) => outcomeKey(v) === label) });
  const openCity = (city: string) => {
    const t = cityReport.cities.get(city) ?? emptyCityTotals();
    setDetail({
      title: `City · ${city}`,
      note: `${t.retailers} retailer${t.retailers === 1 ? "" : "s"} · ${t.single} single · ${t.multiple} multiple · ${t.notVisited} not visited`,
      visits: cityReport.visitsByCity.get(city) ?? [],
    });
  };

  // Each visit sits in exactly one part, so the parts add up to the number on the heading.
  // Every New Visit purpose is listed, even at 0.
  const allVisitSegments = VISIT_KINDS.map((k) => ({
    key: k as string,
    count: activityCounts.kinds[k],
    bg: KIND_COLORS[k],
  }));
  // A Super User's Statuses Visibility choice, the same for every user.
  const hidden = visibilityFor(accessStore.getCurrentUserId());
  const visitSegments = allVisitSegments.filter((s) => !hidden.visit.includes(s.key));
  const allOutcomeSegments = OUTCOMES.map((o) => ({ key: o as string, label: statusLabel(o), count: outcomeCounts[o], ...OUTCOME_SEG[o] }));
  const outcomeSegments = allOutcomeSegments.filter((s) => !hidden.outcome.includes(s.key));
  const hiddenCount = (all: ChartSegment[], shownParts: ChartSegment[]) =>
    all.reduce((n, s) => n + s.count, 0) - shownParts.reduce((n, s) => n + s.count, 0);
  const hiddenNote = (n: number) =>
    n > 0 && <span className="w-full">{n} visit{n === 1 ? " is" : "s are"} in statuses hidden by the Super User.</span>;

  const periodDate = (key: string) => formatAppDate(new Date(appDayStartMs(key)), { day: "numeric", month: "short", year: "numeric" });
  const byPickedSalesmen = (v: Visit) => selectedSalesmen.length === 0 || selectedSalesmen.includes(v.salesman);
  const today = appDateKey();
  // Visits the current choices leave out, said out loud so they don't look lost.
  const newerLeftOut = visits.filter((v) => byPickedSalesmen(v) && appDateKey(v.date) > to && appDateKey(v.date) <= today).length;
  const otherSalesmenLeftOut = selectedSalesmen.length ? filterVisitsForReport(visits, from, to).length - filtered.length : 0;

  const selectionSummary =
    selectedSalesmen.length === 0
      ? `All salesmen (${sortedSalesmen.length || 0})`
      : selectedSalesmen.length === 1
        ? selectedSalesmen[0]
        : `${selectedSalesmen.length} salesmen combined`;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h3 className="text-sm font-semibold flex items-center gap-1.5"><BarChart3 className="w-4 h-4 text-muted-foreground" /> Reports &amp; Analysis</h3>
        {canExport && <ExportCsvDialog visits={salesmanVisits} retailers={retailers} defaultFrom={from} defaultTo={to} />}
      </div>
      <div className="space-y-1.5 rounded-xl border-2 border-primary/40 bg-primary/10 px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-primary">
            <CalendarIcon className="h-4 w-4 shrink-0" />
            <span>{periodDate(from)} – {periodDate(to)}</span>
          </p>
          {onChangePeriod && <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 text-xs" onClick={onChangePeriod}>Change</Button>}
        </div>
        <p className="text-xs text-foreground">
          <b className="tabular-nums">{filtered.length}</b> visit{filtered.length === 1 ? "" : "s"} counted · Salesmen:{" "}
          <b>{selectedSalesmen.length ? selectedSalesmen.join(", ") : `All (${sortedSalesmen.length})`}</b>
        </p>
        {newerLeftOut > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {newerLeftOut} newer visit{newerLeftOut === 1 ? " is" : "s are"} after this period and not counted.
            <button type="button" className="underline" onClick={onIncludeToday}>Include up to today</button>
          </p>
        )}
        {otherSalesmenLeftOut > 0 && (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            <Users className="h-3.5 w-3.5 shrink-0" />
            {otherSalesmenLeftOut} visit{otherSalesmenLeftOut === 1 ? "" : "s"} by other salesmen not counted.
            <button type="button" className="underline" onClick={onAllSalesmen}>Show all salesmen</button>
          </p>
        )}
      </div>

      {shown.status && (
      <CollapsibleSection compact title="Visit Status" badge={filtered.length} subtitle={selectionSummary}>
        <SegmentViews
          segments={visitSegments}
          total={filtered.length}
          view={views.status}
          onSelect={openStatus}
          footer={
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-1.5 border-t text-[0.625rem] text-muted-foreground">
              <span><b className="text-foreground tabular-nums">{activityCounts.cities}</b> Cities</span>
              <span><b className="text-foreground tabular-nums">{activityCounts.areas}</b> Areas</span>
              <span><b className="text-foreground tabular-nums">{activityCounts.shops}</b> Shops</span>
              {activityCounts.missingShop > 0 && (
                <span>· <b className="text-foreground tabular-nums">{activityCounts.missingShop}</b> visit{activityCounts.missingShop === 1 ? "" : "s"} to Unassigned Shops</span>
              )}
              {hiddenNote(hiddenCount(allVisitSegments, visitSegments))}
            </div>
          }
        />
      </CollapsibleSection>
      )}

      {shown.outcome && (
      <CollapsibleSection compact title="Outcome" badge={filtered.length} subtitle={selectionSummary}>
        <SegmentViews
          segments={outcomeSegments}
          total={filtered.length}
          view={views.outcome}
          onSelect={openOutcome}
          footer={
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 border-t pt-1.5 text-xs">
              <span>Success rate <b className="tabular-nums text-emerald-700 dark:text-emerald-300">{success.successRate}%</b> <span className="text-[0.625rem] text-muted-foreground">({success.successful.length} Successful of {success.total} visits)</span></span>
              <span>Satisfaction level <b className="tabular-nums text-teal-700 dark:text-teal-300">{success.satisfactionLevel}%</b> <span className="text-[0.625rem] text-muted-foreground">({success.satisfactory.length} Satisfactory of {success.total} visits)</span></span>
              {hiddenNote(hiddenCount(allOutcomeSegments, outcomeSegments))}
            </div>
          }
        />
      </CollapsibleSection>
      )}

      {shown.city && (
      <CollapsibleSection compact title="City wise Analysis" badge={filtered.length} subtitle={selectionSummary}>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 mb-1.5 text-[0.625rem]">
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-yellow-400" />Single Visit</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-green-400" />Multiple Visits</span>
          <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-300" />Not Visited</span>
          <span className="text-muted-foreground">· Numbers: Retailers / Single / Multiple / Not Visited · Visits</span>
        </div>
        <CityViews rows={cityRows} view={views.city} onSelect={openCity} />

        <CitySummary
          cityCount={cityRows.length}
          visits={{ total: cityReport.visits, assigned: shownTotals.visits, noCity: cityReport.visitsWithoutCity, unassigned: cityReport.visitsShopMissing }}
          retailers={{ total: cityReport.shops, assigned: assignedShops, noCity: cityReport.shopsWithoutCity, idle: idleCityShops }}
          duplicateShops={cityReport.duplicateShops}
          missingShopTotal={cityReport.missingShopTotal}
        />
      </CollapsibleSection>
      )}

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{detail?.title}</DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">
                <b className="tabular-nums text-foreground">{detail.visits.length}</b> visit{detail.visits.length === 1 ? "" : "s"} · {periodDate(from)} – {periodDate(to)} · {selectionSummary}
              </p>
              {detail.note && <p className="text-xs">{detail.note}</p>}
              {detail.visits.length > 0 && (
                <div className="space-y-1 text-[0.6875rem]">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-semibold">Visit types</span>
                    {detailBreakdown.kinds.map(([k, n]) => <Badge key={k} variant="secondary" className="text-[0.625rem]">{k} {n}</Badge>)}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-semibold">Outcomes</span>
                    {detailBreakdown.outcomes.map(([k, n]) => <Badge key={k} variant="outline" className="text-[0.625rem]">{k} {n}</Badge>)}
                  </div>
                </div>
              )}
              <div className="max-h-[50vh] overflow-y-auto">
                {detail.visits.length === 0 ? (
                  <EmptyHint text="No visits behind this count yet." />
                ) : (
                  <ul className="divide-y">
                    {[...detail.visits].sort((a, b) => b.date.localeCompare(a.date)).map((v) => {
                      const r = retailerById.get(v.retailerId);
                      return (
                        <li key={v.id} className="py-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium">{r?.name ?? "Unassigned Shop"}</div>
                              <PlaceText city={visitCity(v, r)} area={visitArea(v, r)} />
                              <div className="text-[0.6875rem] text-muted-foreground">
                                {formatAppDateTime(v.date)} · {v.salesman || "—"}
                              </div>
                              <div className="mt-0.5 text-[0.6875rem]">
                                {visitKind(v)}{v.purpose && v.purpose !== visitKind(v) ? ` · ${v.purpose}` : ""}
                              </div>
                            </div>
                            <OutcomeBadge outcome={v.outcome} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}


const STATUS_BAR: Record<VisitStatus, string> = {
  Visited: "bg-emerald-500",
  Holiday: "bg-amber-500",
};

// Full class names (not built from strings) so Tailwind picks them up.
const OUTCOME_SEG: Record<Outcome, { bg: string }> = {
  Satisfactory: { bg: "bg-teal-500" },
  Successful: { bg: "bg-emerald-600" },
  "Not Interested": { bg: "bg-pink-500" },
  "Meeting unsuccessful": { bg: "bg-orange-500" },
  "Not Met": { bg: "bg-slate-500" },
  Complaints: { bg: "bg-red-500" },
  "Linked to Other Company": { bg: "bg-violet-500" },
  Other: { bg: "bg-sky-500" },
};

type ChartSegment = { key: string; label?: string; count: number; bg: string };
/** Which views a report card shows, and how opaque the tile / bar colours are (percent). */
type ChartView = { tiles: boolean; bars: boolean; opacity: number };
type ChartToggle = "tiles" | "bars";
const MIN_OPACITY = 20;

function OpacitySlider({ value, onChange, label = "Opacity" }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <label className="inline-flex items-center gap-1.5 text-[0.625rem] text-muted-foreground">
      {label}
      <input
        type="range"
        min={MIN_OPACITY}
        max={100}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`${label} of chart colours`}
        className="h-1 w-20 cursor-pointer accent-primary"
      />
      <span className="w-7 tabular-nums text-foreground">{value}%</span>
    </label>
  );
}

function ViewChip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.625rem] font-medium transition ${
        on ? "bg-primary text-primary-foreground border-primary" : "bg-background text-muted-foreground border-border hover:bg-muted"
      }`}
    >
      {on && <Check className="w-2.5 h-2.5" />}
      {label}
    </button>
  );
}

/**
 * Tiles and ranked bars for the same segments. Each can be switched off; when both are on they split the
 * width 50:50 (stacked on phones). The tiles stretch to fill their whole half, every part is always shown
 * (grey while it is 0), and tapping a tile or bar opens the visits behind its count.
 */
function SegmentViews({
  segments,
  view,
  footer,
  onSelect,
  total: wholeTotal,
}: {
  /** What the percentages are measured against, when some parts are hidden. */
  total?: number;
  segments: ChartSegment[];
  view: ChartView;
  footer?: React.ReactNode;
  onSelect?: (key: string) => void;
}) {
  const [active, setActive] = useState<string | null>(null);
  const total = wholeTotal ?? segments.reduce((n, s) => n + s.count, 0);
  const pct = (n: number) => (total ? Math.round((n / total) * 100) : 0);
  // A bar is its count out of all visits counted, so a full bar means every visit; a part with visits never vanishes.
  const barWidth = (n: number) => (total && n > 0 ? Math.max(1.5, Math.min(100, (n / total) * 100)) : 0);
  const hover = (key: string | null) => ({ onPointerEnter: () => setActive(key), onPointerLeave: () => setActive(null) });
  const dim = (key: string) => (active !== null && active !== key ? "opacity-40" : "");

  // Only parts that have visits get a tile, packed side by side with no gaps; a part appears (in its own
  // colour) as soon as it has a count, and its bar on the right is always listed.
  const visible = segments.filter((s) => s.count > 0);
  const tiles = (
    <div className="flex h-full flex-col gap-1">
      {total === 0 && <p className="text-xs text-muted-foreground">No visits in this range.</p>}
      <div className="grid flex-1 auto-rows-fr grid-cols-2 gap-1.5" style={{ minHeight: `${Math.ceil(visible.length / 2) * 64}px` }}>
        {visible.map((s, i) => {
          return (
            <button
              key={s.key}
              type="button"
              {...hover(s.key)}
              onClick={() => onSelect?.(s.key)}
              title={`${s.label ?? s.key}: ${s.count} (${pct(s.count)}%) - tap to see the visits`}
              className={`relative isolate flex min-h-[56px] flex-col justify-between overflow-hidden rounded-lg px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                view.opacity < 75 ? "text-foreground" : "text-white"
              } ${dim(s.key)} ${active === s.key ? "ring-2 ring-foreground/40" : ""} ${i === visible.length - 1 && visible.length % 2 === 1 ? "col-span-2" : ""}`}
            >
              <span aria-hidden className={`absolute inset-0 -z-10 ${s.bg}`} style={{ opacity: view.opacity / 100 }} />
              <span className="text-[0.6875rem] leading-tight">{s.label ?? s.key}</span>
              <span className="text-lg font-semibold leading-none tabular-nums">
                {s.count} <span className="text-[0.6875rem] font-normal opacity-90">{pct(s.count)}%</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  const bars = (
    <ul className="space-y-1.5">
      {[...segments].sort((x, y) => y.count - x.count).map((s) => (
        <li key={s.key} {...hover(s.key)} className={`rounded transition ${dim(s.key)} ${active === s.key ? "bg-muted" : ""}`}>
          <button type="button" onClick={() => onSelect?.(s.key)} className="block w-full rounded px-1 text-left" title="Tap to see the visits">
            <div className="flex items-baseline justify-between gap-2 text-[0.6875rem] leading-4">
              <span className="min-w-0 truncate">{s.label ?? s.key}</span>
              <span className="shrink-0">
                <b className="font-semibold tabular-nums">{s.count}</b>{" "}
                <span className="text-muted-foreground tabular-nums">of {total} · {pct(s.count)}%</span>
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div className={`h-full rounded-full ${s.bg}`} style={{ width: `${barWidth(s.count)}%`, opacity: view.opacity / 100 }} />
            </div>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-1.5">
      <div className={`grid gap-3 ${view.tiles && view.bars ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
        {view.tiles && tiles}
        {view.bars && bars}
      </div>
      {footer}
    </div>
  );
}

type CityRow = { city: string; retailers: number; single: number; multiple: number; notVisited: number; visits: number };

/**
 * City wise tiles (filling their half) and ranked bars (longest = most retailers), each split into
 * single / multiple / not-visited retailers. Same 50:50 layout, toggles and opacity as the other report cards.
 * Tapping a city opens the visits behind its count.
 */
function CityViews({ rows, view, onSelect }: { rows: CityRow[]; view: ChartView; onSelect: (city: string) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const ranked = [...rows].sort((a, b) => b.visits - a.visits || b.retailers - a.retailers || a.city.localeCompare(b.city));
  const max = Math.max(1, ...rows.map((r) => r.retailers));
  const hover = (key: string) => ({ onPointerEnter: () => setActive(key), onPointerLeave: () => setActive(null) });
  const dim = (key: string) => (active !== null && active !== key ? "opacity-40" : "");
  const detail = (r: CityRow) => `${r.city}: ${r.retailers} retailers · ${r.single} single · ${r.multiple} multiple · ${r.notVisited} not visited · ${r.visits} visit${r.visits === 1 ? "" : "s"}`;
  const share = (n: number, r: CityRow) => `${(n / (r.retailers || 1)) * 100}%`;

  const split = (r: CityRow) => (
    <>
      <div className="h-full bg-yellow-400" style={{ width: share(r.single, r) }} />
      <div className="h-full bg-green-400" style={{ width: share(r.multiple, r) }} />
      <div className="h-full bg-red-300" style={{ width: share(r.notVisited, r) }} />
    </>
  );

  if (rows.length === 0) {
    return <p className="py-2 text-xs text-muted-foreground">No city is marked on any visit in this date range and salesmen selection.</p>;
  }

  const tiles = (
    <div className="grid h-full auto-rows-fr grid-cols-2 gap-1.5" style={{ minHeight: `${Math.ceil(ranked.length / 2) * 84}px` }}>
      {ranked.map((r, i) => (
        <button
          key={r.city}
          type="button"
          {...hover(r.city)}
          onClick={() => onSelect(r.city)}
          title={`${detail(r)} - tap to see the visits`}
          className={`relative isolate flex min-h-[72px] flex-col justify-between overflow-hidden rounded-lg px-2.5 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            view.opacity >= 75 ? "text-white" : "text-foreground"
          } ${dim(r.city)} ${active === r.city ? "ring-2 ring-foreground/40" : ""} ${i === ranked.length - 1 && ranked.length % 2 === 1 ? "col-span-2" : ""}`}
        >
          <span aria-hidden className="absolute inset-0 -z-10 bg-sky-600" style={{ opacity: view.opacity / 100 }} />
          <span className="text-[0.6875rem] font-medium leading-tight">{r.city}</span>
          <span className="text-lg font-semibold leading-none tabular-nums">
            {r.retailers} <span className="text-[0.6875rem] font-normal opacity-90">retailer{r.retailers === 1 ? "" : "s"}</span>
          </span>
          <span className="text-[0.6875rem] leading-tight">{r.visits} visit{r.visits === 1 ? "" : "s"}</span>
          <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-foreground/10">{split(r)}</div>
        </button>
      ))}
    </div>
  );

  const bars = (
    <ul className="space-y-1.5">
      {ranked.map((r) => (
        <li key={r.city} {...hover(r.city)} title={detail(r)} className={`rounded transition ${dim(r.city)} ${active === r.city ? "bg-muted" : ""}`}>
          <button type="button" onClick={() => onSelect(r.city)} className="block w-full rounded px-1 text-left">
            <div className="flex items-baseline justify-between gap-2 text-[0.6875rem] leading-4">
              <span className="truncate">{r.city}</span>
              <span className="flex shrink-0 items-center gap-1 text-[0.625rem] tabular-nums">
                <b className="text-blue-600 dark:text-blue-400">{r.retailers}</b>
                <span className="text-yellow-600 dark:text-yellow-400">{r.single}</span>/
                <span className="text-green-600 dark:text-green-400">{r.multiple}</span>/
                <span className="text-red-600 dark:text-red-400">{r.notVisited}</span>
                <span className="ml-1 font-semibold text-foreground">· {r.visits} visit{r.visits === 1 ? "" : "s"}</span>
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-muted overflow-hidden">
              <div className="flex h-full overflow-hidden rounded-full" style={{ width: `${(r.retailers / max) * 100}%`, opacity: view.opacity / 100 }}>
                {split(r)}
              </div>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className={`grid gap-3 ${view.tiles && view.bars ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"}`}>
      {view.tiles && tiles}
      {view.bars && bars}
    </div>
  );
}

/* ---------------- Planner ---------------- */
function toISODateStr(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** ISO date string `days` after `dateStr`. */
function addDaysISO(dateStr: string, days: number) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toISODateStr(d);
}

/** What a calendar cell says about that day's plan. */
type PlanDayInfo = { total: number; done: number; late: boolean };
const PlanDaysContext = createContext<Map<string, PlanDayInfo>>(new Map());

const PLAN_TONE = {
  planned: "bg-primary/10 text-primary",
  done: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  late: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
  extra: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};

/** A calendar day with the number of shops planned, coloured by how the day went. */
function PlanDayButton({ children, ...props }: React.ComponentProps<typeof CalendarDayButton>) {
  const info = useContext(PlanDaysContext).get(toISODateStr(props.day.date));
  const shown = info && !props.modifiers.outside ? info : undefined;
  const tone = !shown
    ? ""
    : props.modifiers.selected
      ? "bg-primary-foreground text-primary"
      : shown.done === shown.total ? PLAN_TONE.done : shown.late ? PLAN_TONE.late : PLAN_TONE.planned;
  return (
    <CalendarDayButton {...props} title={shown ? `${shown.total} planned, ${shown.done} visited` : undefined}>
      {children}
      {shown && (
        <span className={`min-w-5 rounded-full px-1.5 py-px !text-[0.625rem] font-semibold leading-tight tabular-nums !opacity-100 ${tone}`}>
          {shown.total}
        </span>
      )}
    </CalendarDayButton>
  );
}

const shopCount = (n: number) => `${n} shop${n === 1 ? "" : "s"}`;
const planDate = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, options);
const shopPlace = (r?: Retailer) => [r?.area, r?.city].filter(Boolean).join(", ");

function Planner({
  retailers,
  salesmen,
  currentUser,
  allowed,
}: {
  retailers: Retailer[];
  salesmen: Salesman[];
  currentUser?: AppUser | null;
  allowed: (p: string) => boolean;
}) {
  const isScoped = !!currentUser && isScopedRole(currentUser.role);
  const linkedSalesmen = isScoped
    ? salesmen.filter((s) => (currentUser?.salesmanIds ?? []).includes(s.id))
    : salesmen;

  const [salesmanId, setSalesmanId] = useState<string>(linkedSalesmen[0]?.id ?? "");
  const [plans, setPlans] = useState<VisitPlan[]>(() => store.getPlans());
  const [selectedDate, setSelectedDate] = useState<Date>(() => localDateFromKey(appDateKey()));
  const [month, setMonth] = useState<Date>(() => localDateFromKey(appDateKey()));
  /** Choosing shops for a day that already has a plan. A day without one always shows the choices. */
  const [picking, setPicking] = useState(false);
  /** Ticking shops in order to remove them. */
  const [removing, setRemoving] = useState(false);
  const [toRemove, setToRemove] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [wipeOpen, setWipeOpen] = useState(false);
  /** Shop the user tried to add while it is already planned within the next 7 days. */
  const [conflict, setConflict] = useState<{ retailer: Retailer; clashes: VisitPlan[] } | null>(null);
  const dayRef = useRef<HTMLElement>(null);

  // Only a Super User may clear the whole planner (no users set up yet = owner mode, which has full rights).
  const isSuperUser = !currentUser || currentUser.role === "Super Admin";

  useOnSync(() => setPlans(store.getPlans()));

  const resetDayView = () => {
    setPicking(false);
    setRemoving(false);
    setToRemove([]);
    setSearch("");
  };

  const handleSelectSalesman = (id: string) => {
    setSalesmanId(id);
    resetDayView();
  };

  useEffect(() => {
    // Pick one at the start, and move on if the picked one has since been removed or unlinked.
    const first = linkedSalesmen[0];
    if (!first || linkedSalesmen.some((s) => s.id === salesmanId)) return;
    handleSelectSalesman(first.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedSalesmen.map((s) => s.id).join(",")]);

  const todayStart = useMemo(() => localDateFromKey(appDateKey()), []);
  const todayISO = toISODateStr(todayStart);
  const selectedDateStr = toISODateStr(selectedDate);
  const isPast = selectedDate < todayStart;

  const knownRetailers = useMemo(() => new Map(retailers.map((r) => [r.id, r])), [retailers]);
  const salesmanRetailers = useMemo(
    () => retailers.filter((r) => r.salesmanId === salesmanId).sort((a, b) => a.name.localeCompare(b.name)),
    [retailers, salesmanId]
  );

  const filteredRetailers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return salesmanRetailers;
    return salesmanRetailers.filter((r) => [r.name, r.city, r.area].some((s) => (s || "").toLowerCase().includes(q)));
  }, [salesmanRetailers, search]);

  const myPlans = useMemo(() => plans.filter((p) => p.salesmanId === salesmanId), [plans, salesmanId]);
  const plan = myPlans.find((p) => p.date === selectedDateStr);
  /** Shops ticked on the selected day: always exactly what is saved. */
  const plannedIds = plan?.retailerIds ?? [];
  const showPicker = !isPast && (picking || !plan);
  const doneCount = plannedIds.filter((id) => plan?.status?.[id]?.doneAt).length;
  const missedCount = plannedIds.filter((id) => !plan?.status?.[id]?.doneAt && (isPast || plan?.status?.[id]?.missed)).length;
  const removeIds = toRemove.filter((id) => plannedIds.includes(id));

  const showDate = (d: Date) => {
    setMonth(d);
    if (toISODateStr(d) === selectedDateStr) return;
    setSelectedDate(d);
    resetDayView();
  };

  /** From the lists beside the calendar: open the day, and bring it into view on a narrow screen. */
  const openFromList = (iso: string) => {
    showDate(new Date(`${iso}T00:00:00`));
    if (!window.matchMedia("(min-width: 768px)").matches) dayRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const savePlans = (next: VisitPlan[]) => {
    store.setPlans(next);
    setPlans(next);
  };

  /** Changes the selected plan (date + salesman). A plan left with no shops is removed. */
  const updateCurrentPlan = (updater: (p: VisitPlan) => VisitPlan) => {
    const all = store.getPlans();
    const idx = all.findIndex((p) => p.date === selectedDateStr && p.salesmanId === salesmanId);
    if (idx === -1) return;
    const updated = updater(all[idx]);
    savePlans(updated.retailerIds.length ? all.map((p, i) => (i === idx ? updated : p)) : all.filter((_, i) => i !== idx));
  };

  const withoutShops = (p: VisitPlan, ids: string[]): VisitPlan => {
    const status = { ...p.status };
    ids.forEach((id) => delete status[id]);
    return { ...p, retailerIds: p.retailerIds.filter((id) => !ids.includes(id)), status };
  };

  /** Adds a shop to the selected day. `additional` flags it as an extra visit added despite a nearby plan. */
  const commitAddRetailer = (retailerId: string, additional: boolean) => {
    const all = store.getPlans();
    const existing = all.find((p) => p.date === selectedDateStr && p.salesmanId === salesmanId);
    if (existing?.retailerIds.includes(retailerId)) return;
    // Stay on the choices, so more shops can be ticked.
    setPicking(true);
    if (!existing) {
      savePlans([
        {
          id: uid(),
          date: selectedDateStr,
          salesmanId,
          retailerIds: [retailerId],
          status: additional ? { [retailerId]: { additional: true } } : {},
          createdAt: new Date().toISOString(),
          createdByUserId: currentUser?.id,
        },
        ...all,
      ]);
      return;
    }
    const status = { ...existing.status };
    if (additional) status[retailerId] = { ...status[retailerId], additional: true };
    savePlans(all.map((p) => (p === existing ? { ...p, retailerIds: [...p.retailerIds, retailerId], status } : p)));
  };

  /** Plans of this salesman where the shop is already set within 7 days of `dateStr` (before or after). */
  const conflictsFor = (retailerId: string, dateStr: string) => {
    const from = addDaysISO(dateStr, -7);
    const until = addDaysISO(dateStr, 7);
    return myPlans.filter((p) => p.date !== dateStr && p.date >= from && p.date <= until && p.retailerIds.includes(retailerId));
  };

  const toggleRetailer = (retailerId: string) => {
    if (isPast || !salesmanId) return;
    if (plannedIds.includes(retailerId)) {
      setPicking(true);
      updateCurrentPlan((p) => withoutShops(p, [retailerId]));
      return;
    }
    // Adding a shop: warn first when it is already planned within the next 7 days.
    const clashes = conflictsFor(retailerId, selectedDateStr);
    const retailer = knownRetailers.get(retailerId);
    if (clashes.length > 0 && retailer) {
      setConflict({ retailer, clashes });
      return;
    }
    commitAddRetailer(retailerId, false);
  };

  const toggleDone = (retailerId: string) =>
    updateCurrentPlan((p) => {
      const status = { ...p.status };
      const { doneAt, missed, ...rest } = status[retailerId] ?? {};
      if (!doneAt) status[retailerId] = { ...rest, doneAt: new Date().toISOString() };
      else if (rest.additional) status[retailerId] = rest;
      else delete status[retailerId];
      return { ...p, status };
    });

  const markMissed = (retailerId: string) =>
    updateCurrentPlan((p) => ({ ...p, status: { ...p.status, [retailerId]: { ...p.status?.[retailerId], missed: true } } }));

  const removeShop = (retailerId: string) => updateCurrentPlan((p) => withoutShops(p, [retailerId]));

  const removeSelected = () => {
    if (removeIds.length === 0) return;
    const count = removeIds.length;
    if (!confirm(`Delete ${count} selected planned retailer${count === 1 ? "" : "s"}?`)) return;
    updateCurrentPlan((p) => withoutShops(p, removeIds));
    setRemoving(false);
    setToRemove([]);
    toast.success(`Deleted ${count} planned retailer${count === 1 ? "" : "s"}`);
  };

  const deleteAllPlans = () => {
    const removed = store.getPlans().length;
    savePlans([]);
    resetDayView();
    setWipeOpen(false);
    toast.success(`Deleted all ${removed} plan${removed === 1 ? "" : "s"}`);
  };

  const plannedDates = useMemo(() => new Set(myPlans.map((p) => p.date)), [myPlans]);
  const plannedVisitCount = plans.reduce((n, p) => n + p.retailerIds.length, 0);

  const planDays = useMemo(
    () =>
      new Map<string, PlanDayInfo>(
        myPlans.map((p) => {
          const done = p.retailerIds.filter((id) => p.status?.[id]?.doneAt).length;
          return [p.date, { total: p.retailerIds.length, done, late: p.date < todayISO && done < p.retailerIds.length }];
        })
      ),
    [myPlans, todayISO]
  );

  // Next five planned meetings for this salesman, today onward.
  const upcomingPlans = useMemo(
    () => myPlans.filter((p) => p.date >= todayISO && p.retailerIds.length > 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5),
    [myPlans, todayISO]
  );

  // Planned for a past date and never checked off (includes ones tapped "Missed"), newest date first.
  const missedByDate = useMemo(
    () =>
      myPlans
        .filter((p) => p.date < todayISO)
        .map((p) => ({ date: p.date, count: p.retailerIds.filter((id) => knownRetailers.has(id) && !p.status?.[id]?.doneAt).length }))
        .filter((m) => m.count > 0)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [myPlans, knownRetailers, todayISO]
  );
  const missedTotal = missedByDate.reduce((n, m) => n + m.count, 0);

  const monthKey = toISODateStr(month).slice(0, 7);
  const monthPlans = myPlans.filter((p) => p.date.startsWith(monthKey) && p.retailerIds.length > 0);
  const monthFigures = [
    { label: "Days planned", value: monthPlans.length },
    { label: "Shops", value: monthPlans.reduce((n, p) => n + p.retailerIds.length, 0) },
    { label: "Visited", value: monthPlans.reduce((n, p) => n + p.retailerIds.filter((id) => p.status?.[id]?.doneAt).length, 0) },
    { label: "Missed", value: missedByDate.filter((m) => m.date.startsWith(monthKey)).reduce((n, m) => n + m.count, 0) },
  ];

  const dayOffset = Math.round((selectedDate.getTime() - todayStart.getTime()) / 86_400_000);
  const dayWhen =
    dayOffset === 0 ? "Today" : dayOffset === 1 ? "Tomorrow" : dayOffset === -1 ? "Yesterday" : dayOffset > 0 ? `In ${dayOffset} days` : `${-dayOffset} days ago`;
  const salesmanName = linkedSalesmen.find((s) => s.id === salesmanId)?.name;

  if (!allowed("module.planner")) return null;

  return (
    <div className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-lg font-semibold">
          <CalendarDays className="h-4 w-4 text-muted-foreground" /> Visit Planner
        </h2>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          {linkedSalesmen.length > 1 ? (
            <Select value={salesmanId} onValueChange={handleSelectSalesman}>
              <SelectTrigger aria-label="Salesman" className="h-9 min-w-0 flex-1 bg-card sm:w-60 sm:flex-none">
                <div className="flex min-w-0 items-center gap-2">
                  <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <SelectValue placeholder="Select salesman" />
                </div>
              </SelectTrigger>
              <SelectContent>
                {linkedSalesmen.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : salesmanName ? (
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-sm text-muted-foreground">
              <User className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{salesmanName}</span>
            </span>
          ) : null}
          {isSuperUser && plans.length > 0 && (
            <Button size="sm" variant="outline" className="h-9 shrink-0 bg-card text-destructive hover:text-destructive" onClick={() => setWipeOpen(true)}>
              <Trash2 className="mr-1 h-4 w-4" /> Delete all plans
            </Button>
          )}
        </div>
      </div>

      <SuperUserPinDialog
        open={wipeOpen}
        steps={1}
        confirmLabel="Delete all"
        title="Delete all planned visits?"
        description={`This permanently removes ${plans.length} plan${plans.length === 1 ? "" : "s"} (${plannedVisitCount} planned visit${plannedVisitCount === 1 ? "" : "s"}) for every salesman and every date, including past plans and the missed-visits counts. It cannot be undone.`}
        onCancel={() => setWipeOpen(false)}
        onConfirmed={deleteAllPlans}
      />

      {linkedSalesmen.length === 0 ? (
        <div className="rounded-2xl border bg-card p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <CalendarDays className="h-6 w-6 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">No salesman linked</p>
          <p className="mt-1 text-xs text-muted-foreground">Ask an administrator to link a salesman to your account.</p>
        </div>
      ) : (
        <>
          {/* Narrow: calendar, day, lists. Wide: calendar and lists on the left, the day on the right.
              Decided by the room there is here, which depends on the side panel too. */}
          <div className="@container">
          <div className="grid items-start gap-3 @[40rem]:grid-cols-[19rem_minmax(0,1fr)] @[40rem]:grid-rows-[auto_1fr] @[56rem]:grid-cols-[23rem_minmax(0,1fr)]">
            <section aria-label="Calendar" className="overflow-hidden rounded-2xl border bg-card @[40rem]:col-start-1 @[40rem]:row-start-1">
              <div className="p-2">
                <PlanDaysContext.Provider value={planDays}>
                  <Calendar
                    mode="single"
                    captionLayout="dropdown"
                    startMonth={new Date(PLANNER_START_YEAR, 0, 1)}
                    endMonth={new Date(PLANNER_END_YEAR, 11, 31)}
                    month={month}
                    onMonthChange={setMonth}
                    selected={selectedDate}
                    onSelect={(d) => d && showDate(d)}
                    disabled={(d) => d < todayStart && !plannedDates.has(toISODateStr(d))}
                    components={{ DayButton: PlanDayButton }}
                    className="w-full p-0"
                    classNames={{
                      root: "w-full",
                      months: "relative w-full",
                      month: "w-full",
                      table: "w-full",
                      month_grid: "w-full border-collapse",
                      weekdays: "flex w-full",
                      week: "flex w-full mt-0.5",
                    }}
                    style={{ ["--cell-size" as string]: "2.25rem" }}
                  />
                </PlanDaysContext.Provider>
              </div>
              <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-3 pb-2 text-[0.6875rem] text-muted-foreground">
                {([["Planned", PLAN_TONE.planned], ["All visited", PLAN_TONE.done], ["Some missed", PLAN_TONE.late]] as const).map(([label, tone]) => (
                  <li key={label} className="flex items-center gap-1.5">
                    <span className={`h-2.5 w-2.5 rounded-full ring-1 ring-inset ring-current ${tone}`} /> {label}
                  </li>
                ))}
              </ul>
              <div className="border-t bg-muted/30 px-3 py-2">
                <p className="text-[0.6875rem] font-medium">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
                <dl className="mt-1 grid grid-cols-4 divide-x">
                  {monthFigures.map((f) => (
                    <div key={f.label} className="flex flex-col-reverse px-2 first:pl-0">
                      <dt className="text-[0.625rem] text-muted-foreground">{f.label}</dt>
                      <dd className={`text-lg font-semibold leading-tight tabular-nums ${f.label === "Missed" && f.value > 0 ? "text-rose-600 dark:text-rose-400" : ""}`}>{f.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>

            <section
              ref={dayRef}
              aria-label="Selected day"
              className="scroll-mt-20 rounded-2xl border bg-card @[40rem]:col-start-2 @[40rem]:row-span-2 @[40rem]:row-start-1"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b px-4 py-3">
                <div className="min-w-0">
                  <h3 className="text-base font-semibold leading-tight">
                    {selectedDate.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {dayWhen}
                    {plan ? `, ${shopCount(plannedIds.length)} planned` : ""}
                  </p>
                </div>
                {plan && (
                  <div className="flex items-center gap-2">
                    {showPicker ? (
                      <Button size="sm" className="h-8" onClick={() => { setPicking(false); setSearch(""); }}>
                        <Check className="mr-1 h-3.5 w-3.5" /> Done
                      </Button>
                    ) : removing ? (
                      <>
                        <Button size="sm" variant="ghost" className="h-8" onClick={() => { setRemoving(false); setToRemove([]); }}>Cancel</Button>
                        <Button size="sm" variant="destructive" className="h-8" disabled={removeIds.length === 0} onClick={removeSelected}>
                          <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete selected{removeIds.length > 0 ? ` (${removeIds.length})` : ""}
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button size="sm" variant="outline" className="h-8" onClick={() => setRemoving(true)}>
                          <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove shops
                        </Button>
                        {!isPast && (
                          <Button size="sm" className="h-8" onClick={() => setPicking(true)}>
                            <Plus className="mr-1 h-3.5 w-3.5" /> Add shops
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {plan && !showPicker && (
                <div className="border-b px-4 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium tabular-nums">{doneCount} of {plannedIds.length} visited</span>
                    {missedCount > 0 && <span className="font-medium text-rose-600 tabular-nums dark:text-rose-400">{missedCount} missed</span>}
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Shops visited"
                    aria-valuemin={0}
                    aria-valuemax={plannedIds.length}
                    aria-valuenow={doneCount}
                    className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
                  >
                    <div className="h-full rounded-full bg-emerald-500 transition-[width]" style={{ width: `${(doneCount / plannedIds.length) * 100}%` }} />
                  </div>
                </div>
              )}

              <div className="px-4 py-3">
                {showPicker ? (
                  salesmanRetailers.length === 0 ? (
                    <EmptyHint text="No retailers assigned to this salesman yet." />
                  ) : (
                    <>
                      <p className="mb-2 text-xs text-muted-foreground">Tick the shops to visit. Changes save as you go.</p>
                      <div className="relative mb-1">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by shop, area or city" aria-label="Search shops" className="h-9 pl-9" />
                      </div>
                      <ul className="max-h-[28rem] divide-y overflow-y-auto">
                        {filteredRetailers.map((r) => {
                          const ticked = plannedIds.includes(r.id);
                          const st = plan?.status?.[r.id];
                          // A recorded visit is not lost by a stray untick; "Remove shops" still removes it.
                          const recorded = ticked && (st?.doneAt ? "Visited" : st?.missed ? "Missed" : "");
                          // The nearest other day this shop is planned, within the warning window.
                          const gap = (p: VisitPlan) => Math.abs(Date.parse(p.date) - Date.parse(selectedDateStr));
                          const near = ticked ? undefined : conflictsFor(r.id, selectedDateStr).sort((a, b) => gap(a) - gap(b))[0];
                          return (
                            <li key={r.id}>
                              <label className={`flex select-none items-center gap-3 py-2.5 ${recorded ? "" : "cursor-pointer"}`}>
                                <Checkbox checked={ticked} disabled={!!recorded} onCheckedChange={() => toggleRetailer(r.id)} />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm font-medium">{r.name}</span>
                                  <span className="block truncate text-[0.6875rem] text-muted-foreground">{shopPlace(r)}</span>
                                </span>
                                {recorded ? (
                                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${recorded === "Visited" ? PLAN_TONE.done : PLAN_TONE.late}`}>{recorded}</span>
                                ) : near ? (
                                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-medium ${PLAN_TONE.extra}`}>
                                    Also on {planDate(near.date, { day: "numeric", month: "short" })}
                                  </span>
                                ) : null}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                      {filteredRetailers.length === 0 && <EmptyHint text={`No shop matches "${search.trim()}".`} />}
                      <p className="mt-2 border-t pt-2 text-xs font-medium tabular-nums text-muted-foreground">
                        {plannedIds.length > 0 ? `${shopCount(plannedIds.length)} ticked and saved` : "No shop ticked yet"}
                      </p>
                    </>
                  )
                ) : plan ? (
                  <>
                    <div className="flex items-center justify-between gap-2 pb-1 text-[0.6875rem] text-muted-foreground">
                      {removing ? (
                        <label className="flex items-center gap-2 text-xs">
                          <Checkbox
                            checked={removeIds.length === plannedIds.length}
                            onCheckedChange={(checked) => setToRemove(checked === true ? plannedIds : [])}
                          />
                          Select all to delete
                        </label>
                      ) : (
                        <span>Tap the circle when a shop has been visited.</span>
                      )}
                    </div>
                    <ul className="divide-y">
                      {plannedIds.map((id) => {
                        const r = knownRetailers.get(id);
                        const name = r?.name ?? "Unknown retailer";
                        const st = plan.status?.[id];
                        const overdue = isPast && !st?.doneAt && !st?.missed;
                        return (
                          <li key={id} className="py-2.5">
                            <div className="flex items-center gap-3">
                              {removing ? (
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center">
                                  <Checkbox
                                    checked={removeIds.includes(id)}
                                    onCheckedChange={() => setToRemove((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]))}
                                    aria-label={`Select ${name} for deletion`}
                                  />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => toggleDone(id)}
                                  aria-pressed={!!st?.doneAt}
                                  aria-label={st?.doneAt ? `Undo visit to ${name}` : `Mark ${name} visited`}
                                  className="group flex h-8 w-8 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <span
                                    className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors ${
                                      st?.doneAt
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : st?.missed
                                          ? "border-rose-400 text-rose-500"
                                          : "border-muted-foreground/40 text-transparent group-hover:border-emerald-600 group-hover:text-emerald-600"
                                    }`}
                                  >
                                    {!st?.doneAt && st?.missed ? <X className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
                                  </span>
                                </button>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium">{name}</div>
                                <div className="truncate text-[0.6875rem] text-muted-foreground">{shopPlace(r)}</div>
                              </div>
                              {st?.additional && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${PLAN_TONE.extra}`}>Additional</span>}
                              <span
                                className={`shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold ${
                                  st?.doneAt ? PLAN_TONE.done : st?.missed || overdue ? PLAN_TONE.late : PLAN_TONE.planned
                                }`}
                              >
                                {st?.doneAt ? "Visited" : st?.missed ? "Missed" : overdue ? "Not visited" : "Planned"}
                              </span>
                            </div>
                            {overdue && !removing && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 pl-11">
                                <Button size="sm" variant="outline" className="h-7 px-2.5 text-[0.6875rem]" onClick={() => markMissed(id)}>Mark missed</Button>
                                <Button size="sm" variant="ghost" className="h-7 px-2.5 text-[0.6875rem] text-destructive hover:text-destructive" onClick={() => removeShop(id)}>Remove</Button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </>
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">This date has passed and no plan was set.</p>
                )}
              </div>
            </section>

            <div className="space-y-3 @[40rem]:col-start-1 @[40rem]:row-start-2">
              <section className="rounded-2xl border bg-card p-3">
                <h3 className="text-sm font-semibold">Next 5 planned meetings</h3>
                {upcomingPlans.length === 0 ? (
                  <p className="mt-1 text-xs text-muted-foreground">Nothing planned yet. Pick a date and tick the shops.</p>
                ) : (
                  <ul className="mt-1 divide-y">
                    {upcomingPlans.map((p) => {
                      const done = p.retailerIds.filter((id) => p.status?.[id]?.doneAt).length;
                      return (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => openFromList(p.date)}
                            aria-current={p.date === selectedDateStr ? "date" : undefined}
                            className={`flex w-full items-center gap-3 rounded-lg px-1.5 py-2 text-left hover:bg-muted/50 ${p.date === selectedDateStr ? "bg-muted/60" : ""}`}
                          >
                            <span className="flex w-11 shrink-0 flex-col items-center rounded-lg border py-0.5 leading-tight">
                              <span className="text-base font-semibold tabular-nums">{planDate(p.date, { day: "numeric" })}</span>
                              <span className="text-[0.625rem] text-muted-foreground">{planDate(p.date, { month: "short" })}</span>
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-medium">{p.date === todayISO ? "Today" : planDate(p.date, { weekday: "long" })}</span>
                              <span className="block text-[0.6875rem] text-muted-foreground">
                                {shopCount(p.retailerIds.length)}{done > 0 ? `, ${done} visited` : ""}
                              </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              {missedTotal > 0 && (
                <section className="rounded-2xl border bg-card p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                      <AlertTriangle className="h-4 w-4 text-rose-500" /> Missed visits
                    </h3>
                    <span className={`rounded-full px-2 py-0.5 text-[0.625rem] font-semibold tabular-nums ${PLAN_TONE.late}`}>{missedTotal} total</span>
                  </div>
                  <ul className="mt-1 max-h-48 divide-y overflow-y-auto">
                    {missedByDate.map((m) => (
                      <li key={m.date}>
                        <button
                          type="button"
                          onClick={() => openFromList(m.date)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-2 text-left text-sm hover:bg-muted/50 ${m.date === selectedDateStr ? "bg-muted/60" : ""}`}
                        >
                          <span>{planDate(m.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">{shopCount(m.count)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
          </div>

          {/* Shop already planned within the next 7 days */}
          <Dialog open={!!conflict} onOpenChange={(o) => { if (!o) setConflict(null); }}>
            <DialogContent className="w-[calc(100%-1rem)] max-w-sm rounded-xl">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 text-amber-500" /> Already planned
                </DialogTitle>
              </DialogHeader>
              {conflict && (
                <>
                  <p className="text-sm">
                    <span className="font-medium">{conflict.retailer.name}</span> is already planned for{" "}
                    <span className="font-medium">{salesmanName ?? "this salesman"}</span> within 7 days of{" "}
                    {selectedDate.toLocaleDateString(undefined, { day: "numeric", month: "short" })}:
                  </p>
                  <ul className="divide-y rounded-lg border text-sm">
                    {conflict.clashes.map((c) => (
                      <li key={c.date} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span>{planDate(c.date, { weekday: "long", day: "numeric", month: "short" })}</span>
                        <span className="shrink-0 text-[0.6875rem] text-muted-foreground">{shopCount(c.retailerIds.length)} that day</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-[0.6875rem] text-muted-foreground">
                    <b>Ignore</b> adds the shop to {selectedDate.toLocaleDateString(undefined, { day: "numeric", month: "short" })} as a normal visit.{" "}
                    <b>Add Additional</b> adds it as an extra visit on top of the existing plan.
                  </p>
                  <DialogFooter className="gap-2 sm:gap-2">
                    <Button variant="outline" size="sm" onClick={() => setConflict(null)}>Cancel</Button>
                    <Button variant="secondary" size="sm" onClick={() => { commitAddRetailer(conflict.retailer.id, false); setConflict(null); }}>
                      Ignore
                    </Button>
                    <Button size="sm" onClick={() => { commitAddRetailer(conflict.retailer.id, true); setConflict(null); }}>
                      Add Additional
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

/* ---------------- Retailers ---------------- */
type ImportPreview = {
  fileName: string;
  rowCount: number;
  /** Rows dropped because they had no shop name. */
  skipped: number;
  items: Retailer[];
  /** Imported shops whose name matches a shop already in the app. */
  matchExisting: number;
  /** Imported shops repeated within the file itself. */
  matchInFile: number;
};

/** Shop names match ignoring case and extra spaces. */
const shopNameKey = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();

const DUP_FIELDS: { key: keyof Retailer; label: string }[] = [
  { key: "owner", label: "Owner" },
  { key: "city", label: "City" },
  { key: "area", label: "Area" },
  { key: "phone", label: "Phone" },
  { key: "address", label: "Address" },
  { key: "category", label: "Category" },
  { key: "salesmanId", label: "Salesman" },
  { key: "notes", label: "Notes" },
];

/** The existing shop takes the imported shop's details, but a blank imported field never erases a value. */
function mergeShop(existing: Retailer, incoming: Retailer): Retailer {
  const next: Retailer = { ...existing, name: incoming.name.trim() || existing.name };
  for (const { key } of DUP_FIELDS) {
    const v = incoming[key];
    if (v !== undefined && v !== "") (next as Record<string, unknown>)[key] = v;
  }
  return next;
}

function ImportSummaryDialog({
  preview,
  hidden,
  onCancel,
  onConfirm,
}: {
  preview: ImportPreview | null;
  /** Out of the way while the PIN is being asked. */
  hidden: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dups = preview ? preview.matchExisting + preview.matchInFile : 0;
  const rows: [string, number, boolean?][] = preview
    ? [
        ["Rows in file", preview.rowCount],
        ["Skipped (no shop name)", preview.skipped],
        ["Shops to import", preview.items.length],
        ["New shops", preview.items.length - dups],
        ["Match a shop already in the app", preview.matchExisting, preview.matchExisting > 0],
        ["Repeated inside the file", preview.matchInFile, preview.matchInFile > 0],
      ]
    : [];
  return (
    <Dialog open={!!preview && !hidden} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-sm rounded-xl">
        <DialogHeader>
          <DialogTitle className="break-all">Import {preview?.fileName}?</DialogTitle>
        </DialogHeader>
        <ul className="divide-y rounded-lg border text-sm">
          {rows.map(([label, value, warn]) => (
            <li key={label} className="flex items-center justify-between px-3 py-2">
              <span className={label === "Shops to import" ? "font-medium" : "text-muted-foreground"}>{label}</span>
              <span className={`tabular-nums ${label === "Shops to import" ? "font-semibold" : ""} ${warn ? "font-semibold text-amber-600 dark:text-amber-400" : ""}`}>{value}</span>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          {dups > 0
            ? "Every shop is imported. Shops matching by name are flagged Duplicate, and you can compare each pair afterwards."
            : "No shop names clash with your existing shops."}
        </p>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={onCancel}>Cancel</Button>
          <Button onClick={onConfirm}>Yes, import {preview?.items.length}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DuplicatesDialog({
  open,
  pairs,
  salesmen,
  canDelete,
  onClose,
  onResolve,
}: {
  open: boolean;
  pairs: { copy: Retailer; original: Retailer }[];
  salesmen: Salesman[];
  canDelete: boolean;
  onClose: () => void;
  onResolve: (copy: Retailer, mode: "keep" | "delete" | "replace") => void;
}) {
  const show = (r: Retailer, key: keyof Retailer) => {
    const v = r[key];
    if (key === "salesmanId") return salesmen.find((s) => s.id === v)?.name ?? "";
    return typeof v === "string" ? v : "";
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-2xl max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Duplicate shops ({pairs.length})</DialogTitle>
        </DialogHeader>
        {pairs.length === 0 ? (
          <EmptyHint text="No duplicate shops left to review." />
        ) : (
          <div className="space-y-3">
            {!canDelete && (
              <p className="text-[0.6875rem] text-muted-foreground">You can keep both shops here. Deleting or replacing needs the "Delete retailer" permission.</p>
            )}
            {pairs.map(({ copy, original }) => (
              <div key={copy.id} className="rounded-xl border p-3 space-y-2">
                <div className="text-sm font-semibold">{original.name}</div>
                <div className="grid grid-cols-2 gap-2">
                  {([["Existing", original, copy], ["Imported (new)", copy, original]] as const).map(([title, shop, other]) => (
                    <div key={title} className="rounded-lg bg-muted/40 p-2 text-[0.6875rem] space-y-1">
                      <div className="font-semibold">{title}</div>
                      {DUP_FIELDS.map(({ key, label }) => {
                        const value = show(shop, key);
                        const differs = value !== show(other, key);
                        return (
                          <div key={key} className="flex gap-1">
                            <span className="w-14 shrink-0 text-muted-foreground">{label}</span>
                            <span className={`min-w-0 break-words ${differs ? "font-semibold text-amber-700 dark:text-amber-400" : ""}`}>{value || "-"}</span>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button size="sm" variant="outline" onClick={() => onResolve(copy, "keep")}>Keep both</Button>
                  <Button size="sm" variant="outline" disabled={!canDelete} onClick={() => onResolve(copy, "replace")}>Replace existing with new</Button>
                  <Button size="sm" variant="outline" className="text-destructive" disabled={!canDelete} onClick={() => onResolve(copy, "delete")}>Delete new copy</Button>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-[0.625rem] text-muted-foreground">Highlighted values differ between the two shops. Replacing fills the existing shop with the new details (blank fields never erase data) and keeps its visit history.</p>
      </DialogContent>
    </Dialog>
  );
}

/** Column widths shared by the Retailers header and its rows on desktop. */
const RETAILER_ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.4fr)_2.5rem_minmax(0,1fr)_7rem_9rem_4.5rem]";

function Retailers({
  retailers,
  salesmen,
  refresh,
  currentUser,
  allowed,
}: {
  retailers: Retailer[];
  salesmen: Salesman[];
  refresh: () => void;
  currentUser?: AppUser | null;
  allowed: (p: string) => boolean;
}) {
  const isPrivileged = !currentUser || !isScopedRole(currentUser.role);
  const canBulkDelete = allowed("retailer.bulkDelete");
  const canShift = allowed("retailer.assignSalesman");
  const canAdd = allowed("retailer.create");
  const canEditShop = allowed("retailer.edit");
  const canDeleteShop = allowed("retailer.delete");
  const canImport = allowed("retailer.import");
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  /** "Yes, import" was tapped: a Super User PIN is needed before anything is saved. */
  const [importPin, setImportPin] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const canSeeAddedBy = (r: Retailer) => isPrivileged || r.addedByUserId === currentUser?.id;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [salesmanFilter, setSalesmanFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Retailer | null>(null);


  const sortedSalesmen = [...salesmen].sort((a, b) => a.name.localeCompare(b.name));
  const salesmanName = (id?: string) => sortedSalesmen.find((s) => s.id === id)?.name;

  const visitAreas = areasFromVisits(store.getVisits());

  const searched = retailers
    .filter((r) =>
      salesmanFilter === "all"
        ? true
        : salesmanFilter === "unassigned"
          ? !r.salesmanId
          : r.salesmanId === salesmanFilter
    )
    .filter((r) =>
      [r.name, r.city, r.area, r.owner, r.address, ...(visitAreas.get(r.id) ?? [])].some((s) => (s || "").toLowerCase().includes(q.toLowerCase()))
    );

  // New and edited shops: flagged until this user acknowledges them.
  const ackUser = currentUser?.id ?? "owner";
  const acks = acksFor(ackUser);
  const [view, setView] = useState<ChangeView>("all");
  const viewed = view === "all" ? searched : searched.filter((r) => matchesView(r, view, acks));
  const pendingShops = retailers.filter((r) => matchesView(r, "pending", acks));
  const [, setAckVersion] = useState(0);
  const acknowledgeShops = (shops: Retailer[]) => {
    acknowledge(ackUser, shops);
    setAckVersion((v) => v + 1);
  };

  // "Added by" and "User" say who added a shop, so only people who may see that get them.
  const [shopFilters, setShopFilters] = useState(NO_SHOP_FILTERS);
  const appUsers = accessStore.getUsers();
  const filtering = view !== "all" || Object.values(shopFilters).some(Boolean);
  const filtered = filterShops(viewed, shopFilters, appUsers);
  const filterOptions = shopFilterOptions(viewed, shopFilters, appUsers);

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: Retailer[] }[] = [];
    sortedSalesmen.forEach((s) => {
      const items = filtered.filter((r) => r.salesmanId === s.id).sort((a, b) => a.name.localeCompare(b.name));
      if (items.length) out.push({ key: s.id, label: s.name, items });
    });
    const un = filtered.filter((r) => !r.salesmanId || !sortedSalesmen.some((s) => s.id === r.salesmanId))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (un.length) out.push({ key: "unassigned", label: "Unassigned", items: un });
    return out;
  }, [filtered, salesmen]);

  // Salesman sections start closed, and start open while the shops are filtered, so the matches are in view.
  // `openGroups` holds the sections the user has tapped away from that starting state.
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  const toggleGroup = (k: string) =>
    setOpenGroups((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  const changeShopFilters = (next: typeof NO_SHOP_FILTERS) => {
    setShopFilters(next);
    setOpenGroups([]);
  };

  const visitsOf = (ids: Set<string>) => store.getVisits().filter((v) => ids.has(v.retailerId)).length;
  const keptVisitsWarning = (n: number) =>
    n ? ` ${n} recorded visit${n === 1 ? "" : "s"} will stay in History as "Unknown shop" and leave City wise Analysis.` : "";

  const remove = (id: string) => {
    if (!confirm(`Delete this retailer?${keptVisitsWarning(visitsOf(new Set([id])))}`)) return;
    store.setRetailers(store.getRetailers().filter((r) => r.id !== id));
    refresh();
  };

  // Only retailers this user can actually see may be selected or deleted.
  const visibleIds = useMemo(() => new Set(retailers.map((r) => r.id)), [retailers]);
  const selectedIds = selected.filter((id) => visibleIds.has(id));
  const filteredIds = filtered.map((r) => r.id);
  const allFilteredSelected = filteredIds.length > 0 && filteredIds.every((id) => selectedIds.includes(id));

  const toggleOne = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const toggleMany = (ids: string[], on: boolean) =>
    setSelected((prev) => (on ? Array.from(new Set([...prev, ...ids])) : prev.filter((x) => !ids.includes(x))));
  const exitSelectMode = () => {
    setSelectMode(false);
    setSelected([]);
  };

  const bulkDelete = () => {
    const ids = new Set(selectedIds);
    store.setRetailers(store.getRetailers().filter((r) => !ids.has(r.id)));
    toast.success(`Deleted ${ids.size} retailer${ids.size === 1 ? "" : "s"}`);
    setConfirmOpen(false);
    exitSelectMode();
    refresh();
  };

  const assign = (id: string, salesmanId: string) => {
    const known = knownAreas(store.getRetailers());
    store.setRetailers(
      store.getRetailers().map((r) => (r.id === id ? markChanged(r, { ...r, salesmanId: salesmanId === "none" ? undefined : salesmanId }, currentUser?.name, known) : r))
    );
    toast.success("Salesman updated");
    refresh();
  };

  // Shift / Assign: move every selected retailer (including unassigned ones) to a chosen salesman.
  const shiftTo = (targetId: string) => {
    const ids = new Set(selectedIds);
    if (!ids.size) return;
    const label = targetId === "none" ? "Unassigned" : salesmanName(targetId) ?? "salesman";
    const known = knownAreas(store.getRetailers());
    store.setRetailers(
      store.getRetailers().map((r) =>
        ids.has(r.id) ? markChanged(r, { ...r, salesmanId: targetId === "none" ? undefined : targetId }, currentUser?.name, known) : r
      )
    );
    toast.success(`Shifted ${ids.size} retailer${ids.size === 1 ? "" : "s"} to ${label}`);
    setShiftOpen(false);
    exitSelectMode();
    refresh();
  };

  const fileRef = useRef<HTMLInputElement>(null);

  const [importHelp, setImportHelp] = useState(false);
  /** A chosen file waiting for "Ignore and Import" because headings are missing. */
  const [incomplete, setIncomplete] = useState<{ name: string; missing: { id: string; label: string }[]; rows: Record<string, unknown>[] } | null>(null);

  const importFile = async (file: File) => {
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      const headings = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 })[0] ?? [];
      const missing = missingColumns(headings);
      if (missing.length) return setIncomplete({ name: file.name, missing, rows });
      prepareImport(file.name, rows);
    } catch {
      toast.error("Could not read that file. Use a .csv or .xlsx file.");
    }
  };

  const prepareImport = (fileName: string, rows: Record<string, unknown>[]) => {
    const salesmanByName = new Map(salesmen.map((s) => [s.name.trim().toLowerCase(), s.id]));
    const imported: Retailer[] = [];
    rows.forEach((row) => {
      const name = cellOf(row, "name");
      if (!name) return;
      const cat = cellOf(row, "category").toUpperCase();
      const sm = cellOf(row, "salesman").toLowerCase();
      imported.push({
        id: uid(),
        name,
        owner: cellOf(row, "owner"),
        city: cellOf(row, "city"),
        area: cellOf(row, "area"),
        phone: cellOf(row, "phone"),
        address: cellOf(row, "address"),
        notes: cellOf(row, "notes"),
        category: (SHOP_CATEGORIES as readonly string[]).includes(cat) ? (cat as ShopCategory) : undefined,
        salesmanId: salesmanByName.get(sm),
        addedByUserId: currentUser?.id,
        addedByName: currentUser?.name,
      });
    });
    if (!imported.length) return toast.error("No rows found. Include a 'Name' column.");

    // Flag shops whose name matches an existing shop (or an earlier row in the file).
    const existingByKey = new Map<string, string>();
    retailers.forEach((r) => { const k = shopNameKey(r.name); if (!existingByKey.has(k)) existingByKey.set(k, r.id); });
    const firstInFile = new Map<string, string>();
    let matchExisting = 0;
    let matchInFile = 0;
    imported.forEach((item) => {
      const k = shopNameKey(item.name);
      const existing = existingByKey.get(k);
      if (existing) { item.duplicateOf = existing; matchExisting++; }
      else if (firstInFile.has(k)) { item.duplicateOf = firstInFile.get(k); matchInFile++; }
      else firstInFile.set(k, item.id);
    });
    setImportPreview({ fileName, rowCount: rows.length, skipped: rows.length - imported.length, items: imported, matchExisting, matchInFile });
  };

  const confirmImport = () => {
    if (!importPreview) return;
    const { items, matchExisting, matchInFile } = importPreview;
    const dups = matchExisting + matchInFile;
    const known = knownAreas(store.getRetailers());
    store.setRetailers([...items.map((item) => markAdded(item, currentUser?.name, known)), ...store.getRetailers()]);
    toast.success(
      `Imported ${items.length} retailer${items.length === 1 ? "" : "s"}${dups ? ` · ${dups} flagged as duplicate${dups === 1 ? "" : "s"}` : ""}`,
      dups ? { action: { label: "Review", onClick: () => setDupOpen(true) } } : undefined
    );
    setImportPreview(null);
    refresh();
  };

  // Imported shops that still point at a shop that exists (and that this user can see).
  const retailerById = useMemo(() => new Map(retailers.map((r) => [r.id, r])), [retailers]);
  const dupPairs = useMemo(
    () =>
      retailers
        .filter((r) => r.duplicateOf && retailerById.has(r.duplicateOf))
        .map((r) => ({ copy: r, original: retailerById.get(r.duplicateOf as string) as Retailer })),
    [retailers, retailerById]
  );
  const isDupCopy = (r: Retailer) => !!r.duplicateOf && retailerById.has(r.duplicateOf);

  const resolveDuplicate = (copy: Retailer, mode: "keep" | "delete" | "replace") => {
    const all = store.getRetailers();
    const original = all.find((r) => r.id === copy.duplicateOf);
    let next: Retailer[];
    if (mode === "keep") {
      next = all.map((r) => (r.id === copy.id ? { ...r, duplicateOf: undefined } : r));
    } else {
      // Later copies that pointed at this one now point at the original instead.
      next = all
        .filter((r) => r.id !== copy.id)
        .map((r) => {
          if (r.duplicateOf === copy.id) return { ...r, duplicateOf: copy.duplicateOf };
          if (mode === "replace" && original && r.id === original.id) return markChanged(original, mergeShop(original, copy), currentUser?.name, knownAreas(all));
          return r;
        });
    }
    store.setRetailers(next);
    // Visits recorded against the removed copy move to the shop that stays, so none are orphaned.
    if (mode !== "keep" && original) {
      const visits = store.getVisits();
      if (visits.some((v) => v.retailerId === copy.id)) {
        store.setVisits(visits.map((v) => (v.retailerId === copy.id ? { ...v, retailerId: original.id } : v)));
      }
    }
    toast.success(mode === "keep" ? "Both shops kept" : mode === "delete" ? "New copy deleted" : "Existing shop updated");
    refresh();
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="text-lg font-semibold">Retailers</h2>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importFile(f);
              e.target.value = "";
            }}
          />
          {canBulkDelete && (
            <Button
              size="sm"
              className="min-h-10 px-2.5 sm:px-3"
              variant={selectMode ? "secondary" : "outline"}
              onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
            >
              {selectMode ? <X className="w-4 h-4 sm:mr-1" /> : <ListChecks className="w-4 h-4 sm:mr-1" />}
              <span className="hidden sm:inline">{selectMode ? "Cancel" : "Select"}</span>
            </Button>
          )}
          {canImport && (
            <Button size="sm" className="min-h-10 px-2.5 sm:px-3" variant="outline" aria-label="Import" onClick={() => setImportHelp(true)}>
              <Upload className="w-4 h-4 sm:mr-1" /> <span className="hidden sm:inline">Import</span>
            </Button>
          )}
          {canAdd && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild><Button size="sm" className="min-h-10"><Plus className="w-4 h-4 mr-1" /> Add</Button></DialogTrigger>
              <RetailerDialog salesmen={sortedSalesmen} currentUser={currentUser} canAssign={canShift} onSaved={() => { refresh(); setOpen(false); }} />
            </Dialog>
          )}
        </div>
      </div>

      {dupPairs.length > 0 && (
        <button
          type="button"
          onClick={() => setDupOpen(true)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-left text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {dupPairs.length} duplicate shop{dupPairs.length === 1 ? "" : "s"} found by shop name
          </span>
          <span className="underline shrink-0">Review</span>
        </button>
      )}

      <ImportHelpDialog
        open={importHelp}
        onCancel={() => setImportHelp(false)}
        onNext={() => {
          setImportHelp(false);
          fileRef.current?.click();
        }}
      />
      <IncompleteImportDialog
        file={incomplete}
        onCancel={() => setIncomplete(null)}
        onIgnore={() => {
          if (incomplete) prepareImport(incomplete.name, incomplete.rows);
          setIncomplete(null);
        }}
      />
      <ImportSummaryDialog preview={importPreview} hidden={importPin} onCancel={() => setImportPreview(null)} onConfirm={() => setImportPin(true)} />
      <SuperUserPinDialog
        open={importPin}
        steps={1}
        destructive={false}
        confirmLabel="Import"
        giveUpMessage="Nothing was imported."
        title={`Import ${importPreview?.items.length ?? 0} shop${importPreview?.items.length === 1 ? "" : "s"}?`}
        description="A Super User's PIN is needed before the shops are saved."
        onCancel={() => setImportPin(false)}
        onConfirmed={() => {
          setImportPin(false);
          confirmImport();
        }}
      />
      <DuplicatesDialog
        open={dupOpen}
        pairs={dupPairs}
        salesmen={salesmen}
        canDelete={allowed("retailer.delete")}
        onClose={() => setDupOpen(false)}
        onResolve={resolveDuplicate}
      />


      <Input placeholder="Search by name, city, area or owner..." value={q} onChange={(e) => setQ(e.target.value)} />

      <Select value={salesmanFilter} onValueChange={setSalesmanFilter}>
        <SelectTrigger><SelectValue placeholder="Filter by salesman" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All salesmen</SelectItem>
          <SelectItem value="unassigned">Unassigned</SelectItem>
          {sortedSalesmen.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
        </SelectContent>
      </Select>

      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[0.6875rem] font-medium text-muted-foreground">Show</span>
        <Select value={view} onValueChange={(v) => { setView(v as ChangeView); setOpenGroups([]); }}>
          <SelectTrigger aria-label="Show shops" className={`h-9 text-xs ${view !== "all" ? "border-primary bg-primary/10 font-semibold" : ""}`}><SelectValue /></SelectTrigger>
          <SelectContent>
            {CHANGE_VIEWS.map((o) => (
              <SelectItem key={o.id} value={o.id}>{o.label}{o.id === "all" ? "" : ` (${retailers.filter((r) => matchesView(r, o.id, acks)).length})`}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {pendingShops.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-primary/40 bg-primary/10 px-3 py-2 text-xs">
          <span className="font-semibold">{pendingShops.length} shop{pendingShops.length === 1 ? " has" : "s have"} changes you have not acknowledged.</span>
          {view !== "pending" && <button type="button" className="underline" onClick={() => setView("pending")}>Show them</button>}
          <button
            type="button"
            className="underline"
            onClick={() => {
              const shown = filtered.filter((r) => matchesView(r, "pending", acks));
              if (!shown.length || !confirm(`Acknowledge the changes on ${shown.length} shop${shown.length === 1 ? "" : "s"} shown?`)) return;
              acknowledgeShops(shown);
            }}
          >
            Acknowledge all shown
          </button>
        </div>
      )}

      <ShopFilterBar
        filters={shopFilters}
        options={filterOptions}
        users={appUsers}
        showPeople={isPrivileged}
        shown={filtered.length}
        total={retailers.length}
        onChange={(key: ShopFilterKey, value) => changeShopFilters({ ...shopFilters, [key]: value })}
        onClear={() => changeShopFilters(NO_SHOP_FILTERS)}
      />

      {selectMode && (
        <div className="sticky top-16 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-card p-2.5 shadow-sm">
          <span className="text-sm font-medium">{selectedIds.length} selected</span>
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => toggleMany(filteredIds, !allFilteredSelected)}>
            {allFilteredSelected ? "Deselect All" : `Select All (${filteredIds.length})`}
          </Button>
          {canShift && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={selectedIds.length === 0}
              onClick={() => setShiftOpen(true)}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 mr-1" /> Shift / Assign
            </Button>
          )}
          <Button
            size="sm"
            variant="destructive"
            className="ml-auto h-8"
            disabled={selectedIds.length === 0}
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
          </Button>
        </div>
      )}

      <SuperUserPinDialog
        open={confirmOpen}
        title={`Delete ${selectedIds.length} Retailer${selectedIds.length === 1 ? "" : "s"}?`}
        description={`This permanently removes the selected retailers and cannot be undone.${confirmOpen ? keptVisitsWarning(visitsOf(new Set(selectedIds))) : ""} A Super User must enter their PIN twice to authorize it.`}
        onCancel={() => setConfirmOpen(false)}
        onConfirmed={bulkDelete}
      />

      {/* Shift / Assign: pick the salesman to move every selected retailer to. */}
      <Dialog open={shiftOpen} onOpenChange={setShiftOpen}>
        <DialogContent className="w-[calc(100%-1rem)] max-w-sm rounded-xl p-4">
          <DialogHeader>
            <DialogTitle>Shift / Assign Retailers</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground -mt-1">
            Move {selectedIds.length} selected retailer{selectedIds.length === 1 ? "" : "s"} to a salesman, or unassign them.
          </p>
          <div className="max-h-[45dvh] space-y-1.5 overflow-y-auto pr-0.5">
            {sortedSalesmen.map((s) => (
              <button
                key={s.id}
                type="button"
                className="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted"
                onClick={() => shiftTo(s.id)}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <InitialAvatar name={s.name} className="h-6 w-6 text-[0.625rem]" />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="shrink-0 text-[0.625rem] text-muted-foreground">{retailers.filter((r) => r.salesmanId === s.id).length}</span>
              </button>
            ))}
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted"
              onClick={() => shiftTo("none")}
            >
              <span className="flex min-w-0 items-center gap-2">
                <InitialAvatar name="Unassigned" className="h-6 w-6 text-[0.625rem]" />
                <span className="truncate">Unassigned</span>
              </span>
              <span className="shrink-0 text-[0.625rem] text-muted-foreground">{retailers.filter((r) => !r.salesmanId).length}</span>
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {filtered.length === 0 ? (
        <div className="bg-card rounded-2xl border p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Store className="w-6 h-6 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">{retailers.length ? "No matches" : "No retailers yet"}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {retailers.length ? "Try a different search or filter." : canAdd ? "Tap \"Add\" above to add your first retailer." : "Shops appear here once they are added."}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className={`${RETAILER_ROW} hidden border-b bg-muted/40 px-3 py-1.5 text-[0.6875rem] font-medium text-muted-foreground lg:grid`}>
            <span className="flex gap-1.5"><span className="min-w-7 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted-foreground">#</span>Shop</span>
            <span>City · Area</span>
            <span>Cat.</span>
            <span>Owner</span>
            <span>Phone</span>
            <span>Salesman</span>
            <span className="justify-self-end">{canEditShop || canDeleteShop ? "Edit" : ""}</span>
          </div>
          {groups.map((g) => {
            const isOpen = openGroups.includes(g.key) !== filtering;
            const groupIds = g.items.map((r) => r.id);
            const groupSelected = groupIds.filter((id) => selectedIds.includes(id)).length;
            return (
              <section key={g.key} className="border-b last:border-b-0">
                <div className="flex items-center bg-muted/30 transition-colors hover:bg-muted/60">
                  {selectMode && (
                    <Checkbox
                      className="ml-3 shrink-0"
                      aria-label={`Select all retailers of ${g.label}`}
                      checked={groupSelected === groupIds.length ? true : groupSelected > 0 ? "indeterminate" : false}
                      onCheckedChange={(c) => toggleMany(groupIds, c === true)}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.key)}
                    aria-expanded={isOpen}
                    className="flex min-h-10 min-w-0 flex-1 items-center justify-between gap-2 px-3 py-1.5 text-left"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${isOpen ? "" : "-rotate-90"}`} />
                      <InitialAvatar name={g.label} className="h-6 w-6 text-[0.625rem]" />
                      <span className="truncate text-xs font-semibold">{g.label}</span>
                    </span>
                    <span className="shrink-0 text-[0.6875rem] tabular-nums text-muted-foreground">
                      {g.items.length} shop{g.items.length === 1 ? "" : "s"}
                    </span>
                  </button>
                </div>

                {isOpen && (
                  <ul className="divide-y border-t">
                    {g.items.map((r, i) => (
                      <li key={r.id} className="px-3 py-2 transition-colors hover:bg-muted/40">
                        <div className={RETAILER_ROW}>
                          <div className="order-1 flex min-w-0 items-center gap-1.5">
                            {selectMode && (
                              <Checkbox
                                className="shrink-0"
                                aria-label={`Select ${r.name}`}
                                checked={selectedIds.includes(r.id)}
                                onCheckedChange={() => toggleOne(r.id)}
                              />
                            )}
                            <span className="min-w-7 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted-foreground">{i + 1}.</span>
                            <span className="truncate text-sm font-medium" title={r.name}>{r.name}</span>
                            <ShopFlag shop={r} acks={acks} onAcknowledge={(shop) => acknowledgeShops([shop])} />
                            {isDupCopy(r) && (
                              <button
                                type="button"
                                onClick={() => setDupOpen(true)}
                                className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[0.625rem] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              >
                                Duplicate
                              </button>
                            )}
                          </div>

                          <PlaceText city={visitCity(undefined, r)} area={visitArea(undefined, r)} className="order-3 col-span-2 lg:order-2 lg:col-span-1" />

                          <div className="order-4 col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] text-muted-foreground lg:contents">
                            <span className="lg:order-3">
                              {r.category ? <CategoryBadge category={r.category} /> : <span className="hidden lg:inline">—</span>}
                            </span>
                            <span className="min-w-0 truncate lg:order-4" title={r.owner}>{r.owner || <span className="hidden lg:inline">—</span>}</span>
                            <span className="min-w-0 truncate tabular-nums lg:order-5" title={r.phone}>{r.phone || <span className="hidden lg:inline">—</span>}</span>
                          </div>

                          <div className="order-5 col-span-2 min-w-0 lg:order-6 lg:col-span-1">
                            <Select value={r.salesmanId ?? "none"} onValueChange={(v) => assign(r.id, v)} disabled={!canShift}>
                              <SelectTrigger className="h-8 w-full text-xs" aria-label={`Salesman for ${r.name}`}><SelectValue placeholder="Unassigned" /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Unassigned</SelectItem>
                                {sortedSalesmen.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="order-2 flex shrink-0 items-center gap-1 justify-self-end lg:order-7">
                            {canEditShop && (
                              <Dialog open={editing?.id === r.id} onOpenChange={(o) => setEditing(o ? r : null)}>
                                <DialogTrigger asChild>
                                  <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Edit ${r.name}`}><Pencil className="w-4 h-4 text-muted-foreground" /></Button>
                                </DialogTrigger>
                                {editing?.id === r.id && (
                                  <RetailerDialog salesmen={sortedSalesmen} currentUser={currentUser} canAssign={canShift} initial={r} onSaved={() => { refresh(); setEditing(null); }} />
                                )}
                              </Dialog>
                            )}
                            {canDeleteShop && (
                              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={() => remove(r.id)} aria-label={`Delete ${r.name}`}>
                                <Trash2 className="w-4 h-4 text-destructive" />
                              </Button>
                            )}
                          </div>

                          {(r.address || r.notes || (r.addedByName && canSeeAddedBy(r))) && (
                            <div className="order-8 col-span-full line-clamp-1 text-[0.6875rem] text-muted-foreground/80">
                              {[r.address, r.notes, r.addedByName && canSeeAddedBy(r) ? `Added by: ${r.addedByName}` : ""].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

    </div>
  );
}

function RetailerDialog({
  salesmen,
  onSaved,
  initial,
  currentUser,
  canAssign,
}: {
  salesmen: Salesman[];
  onSaved: () => void;
  initial?: Retailer;
  currentUser?: AppUser | null;
  /** "Assign or change salesman": without it the salesman is shown but cannot be changed. */
  canAssign: boolean;
}) {
  const scoped = !!currentUser && isScopedRole(currentUser.role);
  const [f, setF] = useState<Omit<Retailer, "id">>(
    initial
      ? { name: initial.name, owner: initial.owner, city: initial.city, area: initial.area ?? "", phone: initial.phone, address: initial.address, notes: initial.notes, salesmanId: initial.salesmanId, category: initial.category }
      : { name: "", owner: "", city: "", area: "", phone: "", address: "", notes: "" }
  );
  const save = () => {
    if (!f.name.trim()) return toast.error("Name is required");
    if (initial) {
      const known = knownAreas(store.getRetailers());
      store.setRetailers(store.getRetailers().map((r) => (r.id === initial.id ? markChanged(r, { ...r, ...f }, currentUser?.name, known) : r)));
      toast.success("Retailer updated");
    } else {
      const shop: Retailer = {
        id: uid(),
        ...f,
        salesmanId: scoped ? undefined : f.salesmanId,
        addedByUserId: currentUser?.id,
        addedByName: currentUser?.name,
      };
      store.setRetailers([markAdded(shop, currentUser?.name, knownAreas(store.getRetailers())), ...store.getRetailers()]);
      toast.success("Retailer added");
    }
    onSaved();
  };
  const upd = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <DialogContent className="w-[calc(100%-1rem)] max-w-md max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-xl p-4 sm:p-6">
      <DialogHeader><DialogTitle>{initial ? "Edit retailer" : "Add retailer"}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <Field label="Shop name"><Input value={f.name} onChange={upd("name")} placeholder="Vision Optics" /></Field>
        <Field label="Owner / contact"><Input value={f.owner} onChange={upd("owner")} /></Field>
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <Field label="City"><Input value={f.city} onChange={upd("city")} /></Field>
          <Field label="Area"><Input value={f.area} onChange={upd("area")} placeholder="Saddar" /></Field>
        </div>
        <Field label="Phone"><Input value={f.phone} onChange={upd("phone")} /></Field>
        <Field label="Shop category">
          <Select value={f.category ?? ""} onValueChange={(v) => setF({ ...f, category: v as ShopCategory })}>
            <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
            <SelectContent>
              {SHOP_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>
        {scoped && !initial ? (
          <p className="text-xs text-muted-foreground">
            New retailers you add are saved as <span className="font-medium">Unassigned</span> and tagged with your name.
          </p>
        ) : (
        <Field label="Assigned salesman">
          {!canAssign ? (
            <div className="flex h-9 items-center truncate rounded-md border bg-muted/40 px-3 text-sm">
              {salesmen.find((s) => s.id === f.salesmanId)?.name ?? "Unassigned"}
            </div>
          ) : salesmen.length === 0 ? (
            <p className="text-xs text-muted-foreground">Add salesmen first in the Salesmen tab.</p>
          ) : (
            <Select value={f.salesmanId ?? "none"} onValueChange={(v) => setF({ ...f, salesmanId: v === "none" ? undefined : v })}>
              <SelectTrigger><SelectValue placeholder="Select salesman" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {salesmen.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </Field>
        )}
        <Field label="Address"><Input value={f.address} onChange={upd("address")} /></Field>
        <Field label="Notes"><Textarea value={f.notes} onChange={upd("notes")} rows={2} /></Field>
      </div>
      <DialogFooter><Button className="w-full" onClick={save}>{initial ? "Save changes" : "Save retailer"}</Button></DialogFooter>
    </DialogContent>
  );
}


/* ---------------- Products ---------------- */
/** Capitalises the first letter of every word ("lens type" -> "Lens Type"), leaving the rest as typed. */
function titleCase(s: string) {
  return s.trim().replace(/\s+/g, " ").replace(/(^|[\s/(-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}

/** Built-in categories first, then user-added ones, then any a product already uses (e.g. synced from another device). */
function mergeCategories(defaults: readonly string[], custom: string[], used: string[]) {
  const out = [...defaults];
  [...custom, ...used].forEach((c) => {
    if (c && !out.some((x) => x.toLowerCase() === c.toLowerCase())) out.push(c);
  });
  return out;
}

const ADD_NEW_CATEGORY = "__add_new_category__";

function CategorySelect({
  label,
  value,
  options,
  onChange,
  onAdd,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  /** Persists a new category and returns the name to select (an existing match if it was a duplicate). */
  onAdd: (name: string) => string;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // The Select hands focus back to its trigger as it closes, so focus the input after that.
  useEffect(() => {
    if (!adding) return;
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [adding]);

  const commit = () => {
    const clean = titleCase(name);
    if (!clean) return toast.error("Enter a category name");
    onChange(onAdd(clean));
    setName("");
    setAdding(false);
  };

  return (
    <Field label={label}>
      <Select value={value} onValueChange={(v) => (v === ADD_NEW_CATEGORY ? setAdding(true) : onChange(v))}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          <SelectItem value={ADD_NEW_CATEGORY} className="font-medium text-primary">
            <span className="inline-flex items-center gap-1"><Plus className="w-3.5 h-3.5" /> Add New Category</span>
          </SelectItem>
        </SelectContent>
      </Select>
      {adding && (
        <div className="mt-2 flex items-center gap-2">
          <Input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }}
            placeholder="New Category Name"
          />
          <Button type="button" size="sm" onClick={commit}>Add</Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => { setAdding(false); setName(""); }}>Cancel</Button>
        </div>
      )}
    </Field>
  );
}

function Products({
  products,
  currentUser,
  allowed,
  refresh,
}: {
  products: Product[];
  currentUser?: AppUser | null;
  allowed: (p: string) => boolean;
  refresh: () => void;
}) {
  const isPrivileged = !currentUser || !isScopedRole(currentUser.role);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState<string[]>(LENS_MAIN_CATEGORIES.slice(0, 1));
  const [custom, setCustom] = useState<CustomCategories>(() => store.getCustomCategories());
  useOnSync(() => setCustom(store.getCustomCategories()));
  const mainCategories = useMemo(
    () => mergeCategories(LENS_MAIN_CATEGORIES, custom.main, products.map((p) => p.mainCategory)),
    [custom.main, products]
  );
  const subCategories = useMemo(
    () => mergeCategories(LENS_MATERIALS, custom.sub, products.map((p) => p.subCategory)),
    [custom.sub, products]
  );
  const saveCustom = (next: CustomCategories) => {
    store.setCustomCategories(next);
    setCustom(next);
  };

  const canCreate = allowed("product.create");
  const showList = allowed("module.products");
  const canEdit = (p: Product) => allowed("product.edit") || (isPrivileged === false && p.addedByUserId === currentUser?.id);
  const canDelete = (p: Product) => allowed("product.delete") || (isPrivileged === false && p.addedByUserId === currentUser?.id);

  const filtered = products
    .filter((p) => (categoryFilter === "all" ? true : p.mainCategory === categoryFilter))
    .filter((p) =>
      [p.name, p.brand, p.sku, p.subCategory, p.normalCategory].some((s) => (s || "").toLowerCase().includes(q.toLowerCase()))
    );

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: Product[] }[] = [];
    mainCategories.forEach((cat) => {
      const items = filtered.filter((p) => p.mainCategory === cat).sort((a, b) => a.name.localeCompare(b.name));
      if (items.length) out.push({ key: cat, label: cat, items });
    });
    return out;
  }, [filtered, mainCategories]);

  const toggleGroup = (k: string) =>
    setOpenGroups((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  const toggleExpand = (id: string) =>
    setExpanded((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const remove = (id: string) => {
    if (!confirm("Delete this product?")) return;
    store.setProducts(store.getProducts().filter((p) => p.id !== id));
    refresh();
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="text-lg font-semibold flex items-center gap-1.5"><Package className="w-4 h-4 text-muted-foreground" /> Products</h2>
        {canCreate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button size="sm" className="min-h-10"><Plus className="w-4 h-4 mr-1" /> Add</Button></DialogTrigger>
            <ProductDialog
              currentUser={currentUser}
              mainCategories={mainCategories}
              subCategories={subCategories}
              custom={custom}
              onCustomChange={saveCustom}
              onSaved={() => { refresh(); setOpen(false); }}
            />
          </Dialog>
        )}
      </div>

      {!showList ? (
        <EmptyHint text="Your access does not include the product list. Ask a Super User." />
      ) : (<>
      <Input placeholder="Search by name, brand, SKU, material or coating..." value={q} onChange={(e) => setQ(e.target.value)} />

      <Select value={categoryFilter} onValueChange={setCategoryFilter}>
        <SelectTrigger><SelectValue placeholder="Filter by Lens Type" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All Lens Types</SelectItem>
          {mainCategories.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
        </SelectContent>
      </Select>

      {groups.length === 0 ? (
        <div className="bg-card rounded-2xl border p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Package className="w-6 h-6 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">{products.length ? "No matches" : "No products yet"}</p>
          <p className="text-xs text-muted-foreground mt-1">
            {products.length ? "Try a different search or filter." : "Tap \"Add\" above to record your first lens product."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {groups.map((g) => {
            const isOpen = openGroups.includes(g.key);
            return (
              <li key={g.key} className="bg-card border rounded-2xl overflow-hidden transition-shadow hover:shadow-md">
                <button
                  type="button"
                  onClick={() => toggleGroup(g.key)}
                  className="w-full flex items-center justify-between gap-2 p-3 text-left transition-colors hover:bg-muted/50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    <span className="text-sm font-medium truncate">{g.label}</span>
                  </span>
                  <Badge variant="secondary" className="text-[0.625rem] shrink-0">{g.items.length}</Badge>
                </button>

                {isOpen && (
                  <ul className="border-t divide-y">
                    {g.items.map((p) => {
                      const isExp = expanded.includes(p.id);
                      return (
                        <li key={p.id} className="transition-colors hover:bg-muted/30">
                          <button
                            type="button"
                            onClick={() => toggleExpand(p.id)}
                            className="w-full px-3 py-3 flex items-start justify-between gap-3 text-left"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-sm font-medium truncate">{p.name}</span>
                                {p.brand && <span className="text-xs text-muted-foreground truncate">{p.brand}</span>}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                <Badge variant="secondary" className="text-[0.625rem]">{p.subCategory}</Badge>
                                <Badge variant="secondary" className="text-[0.625rem] bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300">{p.normalCategory}</Badge>
                                {p.price !== undefined && <span className="text-xs font-medium">Rs {p.price}</span>}
                              </div>
                            </div>
                            <ChevronDown className={`w-4 h-4 shrink-0 mt-1 text-muted-foreground transition-transform ${isExp ? "rotate-180" : ""}`} />
                          </button>

                          {isExp && (
                            <div className="px-3 pb-3 -mt-1">
                              <div className="rounded-xl border bg-muted/30 p-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                                {p.index && <Detail label="Index" value={p.index} />}
                                {p.powerRange && <Detail label="Power Range" value={p.powerRange} />}
                                {p.baseCurve && <Detail label="Base Curve" value={p.baseCurve} />}
                                {p.diameter && <Detail label="Diameter" value={p.diameter} />}
                                {p.color && <Detail label="Color / Tint" value={p.color} />}
                                {p.sku && <Detail label="SKU" value={p.sku} />}
                                {p.stock !== undefined && <Detail label="Stock" value={String(p.stock)} />}
                                {p.supplier && <Detail label="Supplier" value={p.supplier} />}
                                {p.warranty && <Detail label="Warranty" value={p.warranty} />}
                                {p.addedByName && <Detail label="Added By" value={p.addedByName} />}
                                {p.notes && (
                                  <div className="col-span-2">
                                    <div className="text-muted-foreground">Notes</div>
                                    <div className="mt-0.5">{p.notes}</div>
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 mt-2">
                                {canEdit(p) && (
                                  <Dialog open={editing?.id === p.id} onOpenChange={(o) => setEditing(o ? p : null)}>
                                    <DialogTrigger asChild>
                                      <Button variant="outline" size="sm" className="h-8 text-xs"><Pencil className="w-3.5 h-3.5 mr-1" /> Edit</Button>
                                    </DialogTrigger>
                                    {editing?.id === p.id && (
                                      <ProductDialog
                                        currentUser={currentUser}
                                        initial={p}
                                        mainCategories={mainCategories}
                                        subCategories={subCategories}
                                        custom={custom}
                                        onCustomChange={saveCustom}
                                        onSaved={() => { refresh(); setEditing(null); }}
                                      />
                                    )}
                                  </Dialog>
                                )}
                                {canDelete(p) && (
                                  <Button variant="outline" size="sm" className="h-8 text-xs text-destructive" onClick={() => remove(p.id)}>
                                    <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      </>)}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className="font-medium mt-0.5">{value}</div>
    </div>
  );
}

function ProductDialog({
  onSaved,
  initial,
  currentUser,
  mainCategories,
  subCategories,
  custom,
  onCustomChange,
}: {
  onSaved: () => void;
  initial?: Product;
  currentUser?: AppUser | null;
  mainCategories: string[];
  subCategories: string[];
  custom: CustomCategories;
  onCustomChange: (next: CustomCategories) => void;
}) {
  const [f, setF] = useState<Omit<Product, "id" | "createdAt" | "addedByUserId" | "addedByName">>(
    initial
      ? {
          name: initial.name,
          brand: initial.brand,
          mainCategory: initial.mainCategory,
          subCategory: initial.subCategory,
          normalCategory: initial.normalCategory,
          index: initial.index ?? "",
          powerRange: initial.powerRange ?? "",
          baseCurve: initial.baseCurve ?? "",
          diameter: initial.diameter ?? "",
          color: initial.color ?? "",
          price: initial.price,
          stock: initial.stock,
          sku: initial.sku ?? "",
          supplier: initial.supplier ?? "",
          warranty: initial.warranty ?? "",
          notes: initial.notes ?? "",
        }
      : {
          name: "",
          brand: "",
          mainCategory: "Single Vision",
          subCategory: "CR-39",
          normalCategory: "Regular (No Coating)",
          index: "",
          powerRange: "",
          baseCurve: "",
          diameter: "",
          color: "",
          price: undefined,
          stock: undefined,
          sku: "",
          supplier: "",
          warranty: "",
          notes: "",
        }
  );

  const upd = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  const addCategory = (kind: "main" | "sub") => (name: string) => {
    const existing = (kind === "main" ? mainCategories : subCategories).find((c) => c.toLowerCase() === name.toLowerCase());
    if (existing) {
      toast.info(`"${existing}" already exists`);
      return existing;
    }
    onCustomChange({ ...custom, [kind]: [...custom[kind], name] });
    toast.success(`Category "${name}" added`);
    return name;
  };

  const save = () => {
    if (!f.name.trim()) return toast.error("Product name is required");
    if (initial) {
      store.setProducts(store.getProducts().map((p) => (p.id === initial.id ? { ...p, ...f } : p)));
      toast.success("Product updated");
    } else {
      store.setProducts([
        {
          id: uid(),
          ...f,
          createdAt: new Date().toISOString(),
          addedByUserId: currentUser?.id,
          addedByName: currentUser?.name,
        },
        ...store.getProducts(),
      ]);
      toast.success("Product added");
    }
    onSaved();
  };

  return (
    <DialogContent className="w-[calc(100%-1rem)] max-w-md max-h-[calc(100dvh-1rem)] overflow-y-auto rounded-xl p-4 sm:p-6">
      <DialogHeader>
        <DialogTitle>{initial ? "Edit Product" : "Add Lens Product"}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <Field label="Product Name"><Input value={f.name} onChange={upd("name")} placeholder="e.g. Varilux Comfort" /></Field>
        <Field label="Brand"><Input value={f.brand} onChange={upd("brand")} placeholder="e.g. Essilor" /></Field>

        <CategorySelect
          label="Main Category - Lens Type"
          value={f.mainCategory}
          options={mainCategories}
          onChange={(v) => setF((prev) => ({ ...prev, mainCategory: v }))}
          onAdd={addCategory("main")}
        />
        <CategorySelect
          label="Sub Category - Material"
          value={f.subCategory}
          options={subCategories}
          onChange={(v) => setF((prev) => ({ ...prev, subCategory: v }))}
          onAdd={addCategory("sub")}
        />
        <Field label="Normal Category - Coating">
          <Select value={f.normalCategory} onValueChange={(v) => setF({ ...f, normalCategory: v as LensCoating })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {LENS_COATINGS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Refractive Index"><Input value={f.index} onChange={upd("index")} placeholder="1.56" /></Field>
          <Field label="Base Curve"><Input value={f.baseCurve} onChange={upd("baseCurve")} placeholder="e.g. 6" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Power Range"><Input value={f.powerRange} onChange={upd("powerRange")} placeholder="-6.00 to +4.00" /></Field>
          <Field label="Diameter (mm)"><Input value={f.diameter} onChange={upd("diameter")} placeholder="70" /></Field>
        </div>
        <Field label="Color / Tint"><Input value={f.color} onChange={upd("color")} placeholder="Clear, Brown, Grey..." /></Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (Rs)">
            <Input
              type="number"
              value={f.price ?? ""}
              onChange={(e) => setF({ ...f, price: e.target.value === "" ? undefined : Number(e.target.value) })}
            />
          </Field>
          <Field label="Stock Quantity">
            <Input
              type="number"
              value={f.stock ?? ""}
              onChange={(e) => setF({ ...f, stock: e.target.value === "" ? undefined : Number(e.target.value) })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU / Code"><Input value={f.sku} onChange={upd("sku")} /></Field>
          <Field label="Warranty"><Input value={f.warranty} onChange={upd("warranty")} placeholder="e.g. 1 year" /></Field>
        </div>
        <Field label="Supplier"><Input value={f.supplier} onChange={upd("supplier")} /></Field>
        <Field label="Notes"><Textarea value={f.notes} onChange={upd("notes")} rows={2} /></Field>
      </div>
      <DialogFooter><Button className="w-full" onClick={save}>{initial ? "Save Changes" : "Save Product"}</Button></DialogFooter>
    </DialogContent>
  );
}

/* ---------------- Team (Retailers + Salesmen) ---------------- */
function Team({
  retailers,
  visits,
  salesmen,
  allSalesmen,
  refreshRetailers,
  refreshSalesmen,
  currentUser,
  allowed,
}: {
  retailers: Retailer[];
  visits: Visit[];
  /** Salesmen this user may see (used by the Retailers list). */
  salesmen: Salesman[];
  /** Every salesman, for the Salesmen sub tab. */
  allSalesmen: Salesman[];
  refreshRetailers: () => void;
  refreshSalesmen: () => void;
  currentUser?: AppUser | null;
  allowed: (p: string) => boolean;
}) {
  const canSeeShops = allowed("module.retailers");
  const canSeeSalesmen = allowed("setting.salesmen");
  const [sub, setSub] = useState<"retailers" | "salesmen">("retailers");
  useEffect(() => {
    const go = () => setSub("retailers");
    window.addEventListener(OPEN_RETAILERS_EVENT, go);
    return () => window.removeEventListener(OPEN_RETAILERS_EVENT, go);
  }, []);
  const active = canSeeShops && canSeeSalesmen ? sub : canSeeShops ? "retailers" : canSeeSalesmen ? "salesmen" : null;

  const subTab = (id: "retailers" | "salesmen", label: string, count: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={active === id}
      onClick={() => setSub(id)}
      className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
        active === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {label}
      <span className="rounded-full bg-muted px-1.5 text-[0.625rem] tabular-nums">{count}</span>
    </button>
  );

  return (
    <div className="space-y-2 pt-2">
      {canSeeShops && canSeeSalesmen && (
        <div role="tablist" aria-label="Team sections" className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1">
          {subTab("retailers", "Retailers", retailers.length)}
          {subTab("salesmen", "Salesmen", allSalesmen.length)}
        </div>
      )}
      {active === "retailers" ? (
        <Retailers retailers={retailers} salesmen={salesmen} refresh={refreshRetailers} currentUser={currentUser} allowed={allowed} />
      ) : active === "salesmen" ? (
        <Salesmen salesmen={allSalesmen} visits={visits} retailers={retailers} refresh={refreshSalesmen} allowed={allowed} />
      ) : (
        <EmptyHint text="Your access does not include the Retailers or Salesmen list. Ask a Super User." />
      )}
    </div>
  );
}

/* ---------------- Salesmen ---------------- */
/** Column widths shared by the Salesmen header and its rows on desktop. */
const SALESMAN_ROW =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_7.5rem_4.5rem_6rem_4.5rem_5.5rem_4.5rem]";

function Salesmen({
  salesmen,
  visits,
  retailers,
  refresh,
  allowed,
}: {
  salesmen: Salesman[];
  visits: Visit[];
  retailers: Retailer[];
  refresh: () => void;
  allowed: (p: string) => boolean;
}) {
  const canAdd = allowed("salesman.create");
  const canRemove = allowed("salesman.delete");
  /** "Salesman details and monthly stats": without it the list is names only. */
  const showDetails = allowed("module.salesmen");
  const rowClass = showDetails ? SALESMAN_ROW : "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3";
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Salesman | null>(null);

  const sorted = [...salesmen].sort((a, b) => a.name.localeCompare(b.name));
  const filtered = sorted.filter((s) =>
    (showDetails ? [s.name, s.city, s.region, s.mobile] : [s.name]).some((x) => (x || "").toLowerCase().includes(q.toLowerCase()))
  );

  const thisMonth = appMonthKey();

  const statsFor = (s: Salesman) => {
    const own = visits.filter((v) => v.salesman === s.name);
    const monthVisits = own.filter((v) => appMonthKey(v.date) === thisMonth);
    const summary = successSummary(monthVisits);
    const successRate = summary.total ? summary.successRate : null;
    const assigned = retailers.filter((r) => r.salesmanId === s.id).length;
    const satisfaction = summary.total ? summary.satisfactionLevel : null;
    return { monthCount: monthVisits.length, successRate, satisfaction, assigned };
  };

  const remove = (id: string) => {
    if (!confirm("Delete this salesman?")) return;
    store.setSalesmen(salesmen.filter((s) => s.id !== id));
    refresh();
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-1.5"><Users className="w-4 h-4 text-muted-foreground" /> Salesmen data</h2>
        {canAdd && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild><Button size="sm"><Plus className="w-4 h-4 mr-1" /> Add</Button></DialogTrigger>
            <SalesmanDialog onSaved={() => { refresh(); setOpen(false); }} />
          </Dialog>
        )}
      </div>

      <Input placeholder={showDetails ? "Search by name, city, region or mobile..." : "Search by name..."} value={q} onChange={(e) => setQ(e.target.value)} />

      {filtered.length === 0 ? (
        <div className="bg-card rounded-2xl border p-8 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
            <Users className="w-6 h-6 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">{salesmen.length ? "No matches" : "No salesmen yet"}</p>
          <p className="text-xs text-muted-foreground mt-1">{salesmen.length ? "Try a different search." : canAdd ? "Tap \"Add\" above to add your first salesman." : "Salesmen appear here once they are added."}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className={`${SALESMAN_ROW} hidden border-b bg-muted/40 px-3 py-1.5 text-[0.6875rem] font-medium text-muted-foreground ${showDetails ? "lg:grid" : ""}`}>
            <span className="flex gap-2"><span className="min-w-7 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted-foreground">#</span>Salesman</span>
            <span>City · Region</span>
            <span>Mobile</span>
            <span className="text-right">Retailers</span>
            <span className="text-right">Visits (month)</span>
            <span className="text-right">Success</span>
            <span className="text-right">Satisfaction</span>
            <span className="justify-self-end">Edit</span>
          </div>
          <ul className="divide-y">
            {filtered.map((s, i) => {
              const stats = statsFor(s);
              const tone = stats.successRate === null ? "" : stats.successRate >= 50 ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300";
              return (
                <li key={s.id} className="px-3 py-2 transition-colors hover:bg-muted/40">
                  <div className={rowClass}>
                    <div className="order-1 flex min-w-0 items-center gap-2">
                      <span className="min-w-7 shrink-0 text-right text-[0.6875rem] tabular-nums text-muted-foreground">{i + 1}.</span>
                      <InitialAvatar name={s.name} className="h-6 w-6 shrink-0 text-[0.625rem]" />
                      <span className="truncate text-sm font-medium" title={s.name}>{s.name}</span>
                    </div>
                    {showDetails && (<>
                    <span className="order-3 col-span-2 flex min-w-0 items-center gap-1 text-[0.6875rem] text-muted-foreground lg:order-2 lg:col-span-1">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{[normalizeCity(s.city || ""), s.region].filter(Boolean).join(" · ") || "No city"}</span>
                    </span>
                    <span className="order-4 col-span-2 flex min-w-0 items-center gap-1 text-[0.6875rem] tabular-nums text-muted-foreground lg:order-3 lg:col-span-1">
                      <Phone className="h-3 w-3 shrink-0" />
                      <span className="truncate">{s.mobile || "—"}</span>
                    </span>
                    <div className="order-5 col-span-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[0.6875rem] tabular-nums text-muted-foreground lg:contents">
                      <span className="lg:order-4 lg:text-right"><b className="text-foreground">{stats.assigned}</b><span className="lg:hidden"> retailers</span></span>
                      <span className="lg:order-5 lg:text-right"><b className="text-foreground">{stats.monthCount}</b><span className="lg:hidden"> visits this month</span></span>
                      <span className="lg:order-6 lg:text-right"><b className={tone || "text-foreground"}>{stats.successRate === null ? "—" : `${stats.successRate}%`}</b><span className="lg:hidden"> success</span></span>
                      <span className="lg:order-7 lg:text-right"><b className="text-foreground">{stats.satisfaction === null ? "—" : `${stats.satisfaction}%`}</b><span className="lg:hidden"> satisfaction</span></span>
                    </div>
                    </>)}
                    <div className="order-2 flex shrink-0 items-center gap-1 justify-self-end lg:order-8">
                      {/* Editing shows the details, so it goes with them. */}
                      {showDetails && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${s.name}`} onClick={() => setEditing(s)}><Pencil className="w-4 h-4 text-muted-foreground" /></Button>}
                      {canRemove && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete ${s.name}`} onClick={() => remove(s.id)}><Trash2 className="w-4 h-4 text-muted-foreground" /></Button>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && <SalesmanDialog key={editing.id} initial={editing} onSaved={() => { refresh(); setEditing(null); }} />}
      </Dialog>
    </div>
  );
}

function SalesmanDialog({ onSaved, initial }: { onSaved: () => void; initial?: Salesman }) {
  const [f, setF] = useState<Omit<Salesman, "id">>(
    initial
      ? { name: initial.name, city: initial.city, region: initial.region, mobile: initial.mobile }
      : { name: "", city: "", region: "", mobile: "" }
  );
  const save = () => {
    const name = f.name.trim();
    if (!name) return toast.error("Name is required");
    const all = store.getSalesmen();
    // Visits refer to a salesman by name, so two salesmen can't share one.
    if (all.some((s) => s.id !== initial?.id && s.name.trim().toLowerCase() === name.toLowerCase()))
      return toast.error("A salesman with this name already exists");
    const next = { ...f, name };
    if (initial) {
      store.setSalesmen(all.map((s) => (s.id === initial.id ? { ...s, ...next } : s)));
      if (initial.name !== name) {
        // Keep this salesman's visit history attached after a rename.
        store.setVisits(store.getVisits().map((v) => (v.salesman === initial.name ? { ...v, salesman: name } : v)));
      }
      toast.success("Salesman updated");
    } else {
      store.setSalesmen([{ id: uid(), ...next }, ...all]);
      toast.success("Salesman added");
    }
    onSaved();
  };
  const upd = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>{initial ? "Edit salesman" : "Add salesman"}</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <Field label="Name"><Input value={f.name} onChange={upd("name")} placeholder="Full name" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="City"><Input value={f.city} onChange={upd("city")} /></Field>
          <Field label="Region"><Input value={f.region} onChange={upd("region")} /></Field>
        </div>
        <Field label="Mobile"><Input value={f.mobile} onChange={upd("mobile")} placeholder="Phone number" /></Field>
      </div>
      {initial && initial.name !== f.name.trim() && f.name.trim() && (
        <p className="text-[0.6875rem] text-muted-foreground">Past visits recorded under "{initial.name}" will show the new name.</p>
      )}
      <DialogFooter><Button className="w-full" onClick={save}>{initial ? "Save changes" : "Save salesman"}</Button></DialogFooter>
    </DialogContent>
  );
}

/* ---------------- Settings ---------------- */
function swatchStyle(value: string): React.CSSProperties {
  if (value === NO_FILL) return { backgroundImage: "linear-gradient(135deg, transparent 45%, var(--border) 45%, var(--border) 55%, transparent 55%)" };
  if (!value) return { background: "var(--muted)" };
  return { backgroundColor: value };
}

function colorLabel(value: string) {
  if (value === NO_FILL) return "No fill";
  if (!value) return "Default";
  for (const g of THEME_PALETTE) {
    const hit = g.colors.find((c) => c.value === value);
    if (hit) return hit.name;
  }
  return "Custom";
}

function ColorPicker({
  label,
  value,
  onChange,
  allowNoFill,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  allowNoFill?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const pick = (v: string) => { onChange(v); setOpen(false); };

  return (
    <div className="flex items-center justify-between gap-3">
      <Label className="text-xs font-medium">{label}</Label>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 rounded-full border pl-1 pr-3 py-1 text-xs hover:bg-accent transition"
          >
            <span className="h-5 w-5 rounded-full border" style={swatchStyle(value)} />
            <span className="text-muted-foreground">{colorLabel(value)}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-64 p-3 space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => pick("")}
              className={`flex-1 h-7 rounded-md border text-[0.6875rem] ${value === "" ? "ring-2 ring-ring" : ""}`}
            >
              Default
            </button>
            {allowNoFill && (
              <button
                type="button"
                onClick={() => pick(NO_FILL)}
                className={`flex-1 h-7 rounded-md border text-[0.6875rem] ${value === NO_FILL ? "ring-2 ring-ring" : ""}`}
              >
                No fill
              </button>
            )}
          </div>
          {THEME_PALETTE.map((g) => (
            <div key={g.group} className="space-y-1.5">
              <div className="text-[0.625rem] uppercase tracking-wide text-muted-foreground">{g.group}</div>
              <div className="grid grid-cols-8 gap-1.5">
                {g.colors.map((c) => (
                  <button
                    key={c.name}
                    type="button"
                    title={c.name}
                    onClick={() => pick(c.value)}
                    style={{ backgroundColor: c.value }}
                    className={`h-6 w-6 rounded-full border ${value === c.value ? "ring-2 ring-ring ring-offset-1" : ""}`}
                  />
                ))}
              </div>
            </div>
          ))}
        </PopoverContent>
      </Popover>
    </div>
  );
}

const THEME_GROUPS = [
  { id: "all", label: "All themes" },
  { id: "light", label: "Light themes" },
  { id: "dark", label: "Dark themes" },
] as const;

const CLASSIC_VALUE = "classic";

/** `canTheme` off: only View & Text Size, which everyone may set for themselves. */
function ThemePanel({ canTheme }: { canTheme: boolean }) {
  const userId = accessStore.getCurrentUserId();
  const [theme, setLocalTheme] = useState<AppTheme>(defaultTheme);
  const [themeGroup, setThemeGroup] = useState<string>("all");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setLocalTheme(getTheme(userId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  useOnSync(() => setLocalTheme(getTheme(userId)));

  const update = (patch: Partial<AppTheme>) => {
    const next = { ...theme, ...patch };
    setLocalTheme(next);
    setTheme(userId, next);
  };

  const visiblePresets = THEME_PRESETS.filter((p) => themeGroup === "all" || p.mode === themeGroup);

  return (
    <section className="bg-card border rounded-2xl overflow-hidden">
      <div className="ov-toolbar px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-current">Appearance</span>
            <span className="block text-[0.6875rem] opacity-85">{canTheme ? "Your own theme & icon pack — independent of other users" : "Your own view & text size"}</span>
          </span>
        </button>
        {open && canTheme && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 text-xs text-current hover:bg-white/15"
            onClick={() => update({ preset: "", background: "", card: "", font: "", accent: "", iconPack: DEFAULT_ICON_PACK, iconPackEnabled: true })}
          >
            Reset
          </Button>
        )}
      </div>

      {open && (
      <div className="p-4 space-y-4">
        {canTheme && (<>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label className="text-xs font-medium">Theme</Label>
            <Select value={themeGroup} onValueChange={setThemeGroup}>
              <SelectTrigger className="h-7 w-36 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {THEME_GROUPS.map((g) => <SelectItem key={g.id} value={g.id} className="text-xs">{g.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Select
            value={theme.preset || CLASSIC_VALUE}
            onValueChange={(v) => update({ preset: v === CLASSIC_VALUE ? "" : v })}
          >
            <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select a theme" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={CLASSIC_VALUE} className="text-xs">Classic · App default</SelectItem>
              {THEME_PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-xs">{p.name} · {p.mood}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(themeGroup === "all" || themeGroup === "light") && (
              <ThemeCard
                name="Classic"
                mood="App default"
                swatches={["linear-gradient(100deg, oklch(0.34 0.11 258), oklch(0.46 0.13 226))", "oklch(0.975 0.004 220)", "oklch(0.33 0.10 255)", "oklch(1 0 0)"]}
                active={!theme.preset}
                onClick={() => update({ preset: "" })}
              />
            )}
            {visiblePresets.map((p) => (
              <ThemeCard
                key={p.id}
                name={p.name}
                mood={p.mood}
                swatches={p.swatches}
                active={theme.preset === p.id}
                onClick={() => update({ preset: p.id })}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <Label className="text-xs font-medium">Icon pack</Label>
              <p className="text-[0.6875rem] text-muted-foreground">Icon color and style, independent of the theme above</p>
            </div>
            <label className="flex items-center gap-1.5 shrink-0 cursor-pointer select-none">
              <span className="text-[0.6875rem] text-muted-foreground">{theme.iconPackEnabled ? "On" : "Off"}</span>
              <Switch checked={theme.iconPackEnabled} onCheckedChange={(v) => update({ iconPackEnabled: v })} />
            </label>
          </div>
          {theme.iconPackEnabled && (
            <>
              <Select value={theme.iconPack || DEFAULT_ICON_PACK} onValueChange={(v) => update({ iconPack: v })}>
                <SelectTrigger className="h-9 text-xs"><SelectValue placeholder="Select an icon pack" /></SelectTrigger>
                <SelectContent>
                  {ICON_PACKS.map((pack) => (
                    <SelectItem key={pack.id} value={pack.id} className="text-xs">{pack.name} · {pack.mood}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2">
                {ICON_PACKS.map((pack) => (
                  <IconPackCard
                    key={pack.id}
                    pack={pack}
                    active={(theme.iconPack || DEFAULT_ICON_PACK) === pack.id}
                    onClick={() => update({ iconPack: pack.id })}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border p-3 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-semibold">Fine tuning</Label>
            <span className="text-[0.625rem] text-muted-foreground">Applies on top of the theme</span>
          </div>
          <ColorPicker label="Accent / toolbar" value={theme.accent} onChange={(v) => update({ accent: v })} />
          <ColorPicker label="Background" value={theme.background} onChange={(v) => update({ background: v })} allowNoFill />
          <ColorPicker label="Ticket / token" value={theme.card} onChange={(v) => update({ card: v })} allowNoFill />
          <ColorPicker label="Font" value={theme.font} onChange={(v) => update({ font: v })} />
        </div>
        </>)}

        <DisplayPanel />

        {canTheme && (
        <div className="rounded-xl border overflow-hidden">
          <div className="ov-toolbar px-3 py-2 text-xs font-semibold">Live preview</div>
          <div className="p-3 bg-background space-y-2">
            <div className="flex gap-2">
              <div className="flex-1 bg-card border rounded-xl p-2">
                <div className="text-[0.625rem] text-muted-foreground">Visits today</div>
                <div className="text-lg font-semibold">12</div>
              </div>
              <div className="flex-1 bg-card border rounded-xl p-2">
                <div className="text-[0.625rem] text-muted-foreground">Retailers</div>
                <div className="text-lg font-semibold">48</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" className="h-7 text-xs">Primary</Button>
              <Badge variant="secondary" className="text-[0.625rem]">Token</Badge>
              <span className="text-xs ov-subheading font-medium">Sub heading</span>
            </div>
          </div>
        </div>
        )}
      </div>
      )}
    </section>
  );
}

function ThemeCard({
  name,
  mood,
  swatches,
  active,
  onClick,
}: {
  name: string;
  mood: string;
  swatches: readonly string[];
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-xl border overflow-hidden transition hover:shadow-md ${active ? "ring-2 ring-ring border-transparent" : ""}`}
    >
      <div className="h-8 w-full" style={{ backgroundImage: swatches[0], backgroundColor: swatches[0] }} />
      <div className="p-2 space-y-1.5" style={{ backgroundColor: swatches[1] }}>
        <div className="flex gap-1">
          {swatches.slice(1).map((c, i) => (
            <span key={i} className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: c }} />
          ))}
        </div>
        <div>
          <div className="text-xs font-semibold" style={{ color: swatches[2] }}>{name}</div>
          <div className="text-[0.625rem] opacity-70" style={{ color: swatches[2] }}>{mood}</div>
        </div>
      </div>
    </button>
  );
}

function IconPackCard({
  pack,
  active,
  onClick,
}: {
  pack: IconPack;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={pack.mood}
      className={`flex flex-col items-center gap-1 rounded-xl border p-2 transition hover:shadow-md ${active ? "ring-2 ring-ring border-transparent" : ""}`}
    >
      <span className={`flex h-7 w-7 items-center justify-center ${pack.chipClass}`}>
        <Sparkles className="w-3.5 h-3.5" />
      </span>
      <span className="text-[0.625rem] font-medium leading-tight text-center truncate w-full">{pack.name}</span>
    </button>
  );
}

function ChoiceRow<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="text-xs font-medium">{label}</div>
      <div role="group" aria-label={label} className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={`min-h-9 rounded-full border px-3 text-xs font-medium transition-colors ${
              value === o.id ? "border-primary bg-primary text-primary-foreground" : "bg-background text-foreground hover:bg-muted"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function DisplayPanel() {
  const userId = accessStore.getCurrentUserId();
  const [prefs, setPrefs] = useState<DisplayPrefs>(defaultDisplay);

  useEffect(() => {
    setPrefs(getDisplay(userId));
  }, [userId]);

  const update = (patch: Partial<DisplayPrefs>) => {
    // Read afresh: the side panel's arrow saves here too.
    const next = { ...getDisplay(userId), ...patch };
    setPrefs(next);
    setDisplay(userId, next);
  };

  return (
    <div className="rounded-xl border p-3 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ALargeSmall className="w-4 h-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0">
            <span className="block text-xs font-semibold">View &amp; Text Size</span>
            <span className="block text-[0.6875rem] text-muted-foreground">Your own choice, saved on this device</span>
          </span>
        </div>
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => update({ ...defaultDisplay, panel: undefined })}>
          <RotateCcw className="mr-1 h-3.5 w-3.5" /> Reset
        </Button>
      </div>
      <ChoiceRow label="App view" options={APP_VIEWS} value={prefs.view} onChange={(view) => update({ view })} />
      <ChoiceRow label="Font" options={APP_FONTS} value={prefs.font} onChange={(font) => update({ font })} />
      <ChoiceRow label="Text size" options={TEXT_SIZES} value={prefs.textSize} onChange={(textSize) => update({ textSize })} />
      <div className="space-y-1.5">
        {/* A picked size also sets the side panel: Small is icons only, the others show names. */}
        <ChoiceRow label="Menu size" options={MENU_SIZES} value={prefs.menuSize} onChange={(menuSize) => update({ menuSize, panel: menuSize === "small" ? "icons" : "names" })} />
        <p className="text-[0.6875rem] text-muted-foreground">Small: icons only. Medium: icons and names. Large: bigger icons and names.</p>
      </div>
    </div>
  );
}

/** A Settings card whose heading collapses and expands its content. */
function SettingsSection({ title, icon, danger = false, children }: { title: string; icon: React.ReactNode; danger?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className={`bg-card border rounded-2xl p-4 ${danger ? "border-destructive/20" : ""}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <h3 className={`text-sm font-semibold flex items-center gap-1.5 ${danger ? "text-destructive" : ""}`}>{icon} {title}</h3>
        <ChevronsUpDown className="w-4 h-4 shrink-0 text-muted-foreground" />
      </button>
      {open && <div className="mt-3 space-y-3">{children}</div>}
    </section>
  );
}

function SettingsPanel({
  onLock,
  currentUser,
  hasUsers,
  onAccessChanged,
}: {
  onLock: () => void;
  currentUser: AppUser | null;
  hasUsers: boolean;
  onAccessChanged: () => void;
}) {
  const allow = (p: string) => !hasUsers || can(currentUser, p);


  const [newPin, setNewPin] = useState("");
  const [wipePin, setWipePin] = useState("");
  const [wipeOpen, setWipeOpen] = useState(false);
  const [recentDays, setRecentDays] = useState(String(store.getSettings().recentVisitsDays ?? 3));
  const [recentLimit, setRecentLimit] = useState(String(store.getSettings().recentVisitsLimit ?? 30));
  const savedWindow = useRef({ days: recentDays, limit: recentLimit });
  useOnSync(() => {
    const s = store.getSettings();
    const before = savedWindow.current;
    const now = { days: String(s.recentVisitsDays ?? 3), limit: String(s.recentVisitsLimit ?? 30) };
    savedWindow.current = now;
    // A box that is being edited is left alone.
    setRecentDays((v) => (v === before.days ? now.days : v));
    setRecentLimit((v) => (v === before.limit ? now.limit : v));
  });

  const saveRecentVisitsConfig = () => {
    const days = Math.max(1, Math.min(90, Number(recentDays) || 3));
    const limit = Math.max(1, Math.min(200, Number(recentLimit) || 30));
    store.setSettings({ ...store.getSettings(), recentVisitsDays: days, recentVisitsLimit: limit });
    setRecentDays(String(days));
    setRecentLimit(String(limit));
    savedWindow.current = { days: String(days), limit: String(limit) };
    toast.success("Recent visits window updated");
  };

  const changePin = async () => {
    if (!/^\d{4}$/.test(newPin)) return toast.error("Enter a 4-digit PIN");
    const hash = await hashPin(newPin);
    store.setSettings({ ...store.getSettings(), pinHash: hash });
    setNewPin("");
    toast.success("PIN updated");
  };

  const confirmWipe = async () => {
    const settings = store.getSettings();
    if (!settings.pinHash) {
      toast.error("No PIN is set on this device");
      return;
    }
    if (!/^\d{4}$/.test(wipePin)) {
      toast.error("Enter your 4-digit PIN");
      return;
    }
    const hash = await hashPin(wipePin);
    if (hash !== settings.pinHash) {
      toast.error("Incorrect PIN");
      return;
    }
    await eraseData();
    localStorage.clear();
    sessionStorage.clear();
    location.reload();
  };


  return (
    <div className="space-y-4 pt-2">
      <h2 className="text-lg font-semibold">Settings</h2>

      {!hasNoAccessView(currentUser) && (
        <section className="bg-card border rounded-2xl p-4">
          <AccessControl currentUser={currentUser} onChanged={onAccessChanged} />
        </section>
      )}

      {currentUser?.role === "Super Admin" && <SystemMonitor />}

      <ThemePanel canTheme={allow("setting.theme")} />

      {allow("setting.recentVisits") && (
        <SettingsSection title="Recent Visits Window" icon={<Clock className="w-4 h-4 text-muted-foreground" />}>
          <p className="text-xs text-muted-foreground">
            Controls the Recent Visits list on Home for every user: shows visits from the last N days of the selected
            date range, capped at a maximum quantity — whichever limit is hit first.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Days">
              <Input inputMode="numeric" type="number" min={1} max={90} value={recentDays} onChange={(e) => setRecentDays(e.target.value)} />
            </Field>
            <Field label="Max quantity">
              <Input inputMode="numeric" type="number" min={1} max={200} value={recentLimit} onChange={(e) => setRecentLimit(e.target.value)} />
            </Field>
          </div>
          <Button size="sm" onClick={saveRecentVisitsConfig}>Save</Button>
        </SettingsSection>
      )}

      <SettingsSection title="Security" icon={<Lock className="w-4 h-4 text-muted-foreground" />}>
        {allow("setting.pin") && (
          <>
            <Field label="Change PIN">
              <Input type="password" inputMode="numeric" maxLength={4} value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))} placeholder="New 4-digit PIN" />
            </Field>
            <div className="flex gap-2">
              <Button size="sm" onClick={changePin}>Update PIN</Button>
              <Button size="sm" variant="outline" onClick={() => { store.setSession(false); accessStore.setCurrentUserId(null); onLock(); }}>Lock app</Button>
            </div>
          </>
        )}
        {!allow("setting.pin") && (
          <Button size="sm" variant="outline" onClick={() => { store.setSession(false); accessStore.setCurrentUserId(null); onLock(); }}>Lock app</Button>
        )}
      </SettingsSection>

      {allow("setting.erase") && (
      <SettingsSection title="Danger zone" icon={<AlertTriangle className="w-4 h-4" />} danger>
        <p className="text-xs text-muted-foreground">This clears everything stored on this device. Requires your PIN to confirm.</p>
        <Dialog open={wipeOpen} onOpenChange={(o) => { setWipeOpen(o); if (!o) setWipePin(""); }}>
          <DialogTrigger asChild>
            <Button variant="destructive" size="sm">Erase all data</Button>
          </DialogTrigger>

          <DialogContent className="max-w-sm">
            <DialogHeader><DialogTitle>Confirm with PIN</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Enter your 4-digit PIN to erase all visits, retailers, salesmen and settings on this device. This cannot be undone.
              </p>
              <Field label="PIN">
                <Input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={wipePin}
                  onChange={(e) => setWipePin(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                  autoFocus
                />
              </Field>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="outline" size="sm" onClick={() => setWipeOpen(false)}>Cancel</Button>
              <Button variant="destructive" size="sm" onClick={confirmWipe}>Erase everything</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SettingsSection>
      )}

      {/* Restoring replaces data and accounts, so Super Users only. */}
      {(!hasUsers || currentUser?.role === "Super Admin") && <BackupRestore />}

      <Documents allowed={allow} />

      <BuildVersion allowed={allow} />

      <p className="text-[0.625rem] text-center text-muted-foreground pt-2">OptiVisit · data stored locally on this device · all dates and times in PKT (GMT+5)</p>
    </div>
  );
}

/* ---------------- Visits tab: salesman list + both logs ---------------- */
const UNASSIGNED_KEY = "unassigned";
type VisitsView = "shops" | "history";

function VisitsTab({
  visits,
  retailers,
  salesmen,
  refresh,
  allowed,
  userKey,
  picked,
  onPickedChange,
}: {
  visits: Visit[];
  retailers: Retailer[];
  salesmen: Salesman[];
  refresh: () => void;
  allowed: (p: string) => boolean;
  /** Whose saved period to use on this device. */
  userKey: string;
  picked: string[] | null;
  onPickedChange: (selected: string[]) => void;
}) {
  const sortedSalesmen = useMemo(() => [...salesmen].sort((a, b) => a.name.localeCompare(b.name)), [salesmen]);
  const allKeys = useMemo(() => [...sortedSalesmen.map((s) => s.id), UNASSIGNED_KEY], [sortedSalesmen]);
  // Everything starts selected. Ids of salesmen that no longer exist are simply ignored.
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<VisitsView>("shops");
  const [newOpen, setNewOpen] = useState(false);
  // The chosen period stays until the user changes it: across tabs, restarts and sign-ins.
  const periodKey = `ov_visits_period_${userKey}`;
  const [saved] = useState(() => readSavedPeriod(periodKey));
  const [preset, setPreset] = useState<VisitRangePreset>(saved.preset);
  const [customFrom, setCustomFrom] = useState(saved.from);
  const [customTo, setCustomTo] = useState(saved.to);
  useEffect(() => {
    try {
      localStorage.setItem(periodKey, JSON.stringify({ preset, from: customFrom, to: customTo }));
    } catch {
      /* the period just won't be remembered */
    }
  }, [periodKey, preset, customFrom, customTo]);
  const presetRangeNow = visitRangeForPreset(preset);
  const fromDate = preset === "custom" ? customFrom : presetRangeNow.from;
  const toDate = preset === "custom" ? customTo : presetRangeNow.to;

  const selected = (picked ?? allKeys).filter((k) => allKeys.includes(k));
  const isAll = selected.length === allKeys.length;
  const toggle = (key: string) => {
    onPickedChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  };
  const noneSelected = selected.length === 0;

  const scopedRetailers = useMemo(
    () =>
      isAll
        ? retailers
        : retailers.filter((r) => (r.salesmanId && allKeys.includes(r.salesmanId) ? selected.includes(r.salesmanId) : selected.includes(UNASSIGNED_KEY))),
    [retailers, selected, allKeys, isAll]
  );
  const scopedVisits = useMemo(() => {
    if (isAll) return visits;
    const ids = new Set(scopedRetailers.map((r) => r.id));
    const names = new Set(sortedSalesmen.filter((s) => selected.includes(s.id)).map((s) => s.name));
    return visits.filter((v) => ids.has(v.retailerId) || names.has(v.salesman));
  }, [visits, scopedRetailers, sortedSalesmen, selected, isAll]);

  // The Visit log follows who recorded each visit; a visit by nobody we know counts as "Unassigned".
  const knownNames = useMemo(() => new Set(sortedSalesmen.map((s) => s.name)), [sortedSalesmen]);
  const loggedVisits = useMemo(() => {
    if (isAll) return visits;
    const names = new Set(sortedSalesmen.filter((s) => selected.includes(s.id)).map((s) => s.name));
    const wantUnassigned = selected.includes(UNASSIGNED_KEY);
    return visits.filter((v) => names.has(v.salesman) || (wantUnassigned && !knownNames.has(v.salesman)));
  }, [visits, sortedSalesmen, selected, isAll, knownNames]);

  const unassignedIds = useMemo(
    () => new Set(retailers.filter((r) => !r.salesmanId || !allKeys.includes(r.salesmanId)).map((r) => r.id)),
    [retailers, allKeys]
  );
  const rows = useMemo(
    () => [
      ...sortedSalesmen.map((s) => ({
        key: s.id,
        label: s.name,
        shops: retailers.filter((r) => r.salesmanId === s.id).length,
        visits: visits.filter((v) => v.salesman === s.name).length,
      })),
      {
        key: UNASSIGNED_KEY,
        label: "Unassigned",
        shops: unassignedIds.size,
        visits: visits.filter((v) => !knownNames.has(v.salesman)).length,
      },
    ],
    [sortedSalesmen, retailers, visits, unassignedIds, knownNames]
  );

  const chosen = rows.filter((r) => selected.includes(r.key));
  const summary = isAll
    ? `All (${rows.length})`
    : chosen.length <= 2
      ? chosen.map((r) => r.label).join(", ")
      : `${chosen.slice(0, 2).map((r) => r.label).join(", ")} +${chosen.length - 2}`;
  const salesmenChip = isAll ? "All salesmen" : noneSelected ? "No salesmen" : summary;

  // One date range drives the summary numbers, both sub-tabs and the per-shop visit counts.
  const hasRange = !!(fromDate || toDate);
  const periodLabel =
    preset === "today" ? "today"
    : preset === "week" ? "this week"
    : preset === "month" ? "this month"
    : hasRange ? "in selected dates"
    : "in total";
  const countPeriodLabel = periodLabel;
  const visitCounts = useMemo(
    () => countVisitsByRetailer(retailers, scopedVisits, fromDate, toDate),
    [retailers, scopedVisits, fromDate, toDate]
  );
  const coverage = useMemo(
    () => summarizeCoverage(countVisitsByRetailer(scopedRetailers, scopedVisits, fromDate, toDate)),
    [scopedRetailers, scopedVisits, fromDate, toDate]
  );
  const historyVisits = useMemo(
    () => loggedVisits.filter((v) => isVisitInDateRange(v, fromDate, toDate)),
    [loggedVisits, fromDate, toDate]
  );

  const showShops = allowed("module.salesmanVisitLog");
  const showHistory = allowed("module.visitLog");
  const canCreateVisit = allowed("visit.create");
  const canDeleteVisit = allowed("visit.delete");
  const activeView: VisitsView | null = showShops && showHistory ? view : showShops ? "shops" : showHistory ? "history" : null;

  return (
    <div className="space-y-4 pt-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="text-lg font-semibold">Visits</h2>
        {canCreateVisit && (
          <Dialog open={newOpen} onOpenChange={setNewOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="min-h-10"><Plus className="w-4 h-4 mr-1" /> New visit</Button>
            </DialogTrigger>
            {newOpen && <VisitDialog retailers={retailers} canCreate={canCreateVisit} onSaved={() => { refresh(); setNewOpen(false); }} />}
          </Dialog>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div role="group" aria-label="Date range" className="grid w-full grid-cols-5 gap-1 sm:flex sm:w-auto sm:items-center sm:gap-1.5">
            {([
              { key: "today", label: "Today", short: "Today" },
              { key: "week", label: "This week", short: "Week" },
              { key: "month", label: "This month", short: "Month" },
              { key: "all", label: "All time", short: "All" },
              { key: "custom", label: "Custom", short: "Custom" },
            ] as const).map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={preset === p.key}
                onClick={() => {
                  // Start a custom range from whatever was showing, so nothing jumps.
                  if (p.key === "custom" && preset !== "custom") { setCustomFrom(fromDate); setCustomTo(toDate); }
                  setPreset(p.key);
                }}
                aria-label={p.label}
                className={`min-h-9 whitespace-nowrap rounded-full border px-1 text-xs font-medium transition-colors sm:px-3 ${
                  preset === p.key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-foreground hover:bg-muted"
                }`}
              >
                {p.key === "custom" && <CalendarIcon className="mr-1 hidden h-3.5 w-3.5 -translate-y-px sm:inline" />}
                <span className="sm:hidden">{p.short}</span>
                <span className="hidden sm:inline">{p.label}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            className={`ml-auto flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors hover:bg-muted ${
              isAll ? "bg-background" : "border-primary/40 bg-primary/10 text-primary"
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{salesmenChip}</span>
            <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>

        {preset === "custom" && (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2 rounded-xl border bg-card p-3">
            <Field label="From">
              <Input type="date" value={customFrom} max={customTo || undefined} onChange={(e) => setCustomFrom(e.target.value)} className="h-9 text-sm" />
            </Field>
            <Field label="To">
              <Input type="date" value={customTo} min={customFrom || undefined} onChange={(e) => setCustomTo(e.target.value)} className="h-9 text-sm" />
            </Field>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 px-2 text-xs"
              disabled={!hasRange}
              onClick={() => { setCustomFrom(""); setCustomTo(""); }}
            >
              <X className="w-3.5 h-3.5 mr-1" /> Clear
            </Button>
          </div>
        )}

        <p aria-live="polite" className="flex items-center gap-2 rounded-xl border-2 border-primary/40 bg-primary/10 px-3 py-2 text-sm font-bold text-primary">
          <CalendarIcon className="h-4 w-4 shrink-0" />
          <span>{periodTitle(preset, fromDate, toDate)}</span>
        </p>

        {open && (
          <div className="rounded-xl border bg-card p-3">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[0.6875rem] text-muted-foreground">Pick whose visits and shops to show</span>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={isAll} onClick={() => onPickedChange(allKeys)}>Check all</Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={noneSelected} onClick={() => onPickedChange([])}>Uncheck all</Button>
                <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setOpen(false)}>Done</Button>
              </div>
            </div>
            <ul className="divide-y border-t">
              {rows.map((r) => (
                <li key={r.key}>
                  <label className="flex cursor-pointer items-center gap-2 py-2 text-sm">
                    <Checkbox checked={selected.includes(r.key)} onCheckedChange={() => toggle(r.key)} />
                    <span className="min-w-0 flex-1 truncate">{r.label}</span>
                    <span className="shrink-0 text-[0.6875rem] text-muted-foreground tabular-nums">
                      {r.shops} shop{r.shops === 1 ? "" : "s"} · {r.visits} visit{r.visits === 1 ? "" : "s"}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {showShops && (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: "Shops", value: String(coverage.shops), hint: salesmenChip, tone: "" },
            { label: "Visited", value: String(coverage.visited), hint: `${coverage.visits} visit${coverage.visits === 1 ? "" : "s"} ${periodLabel}`, tone: "" },
            { label: "Not visited", value: String(coverage.notVisited), hint: periodLabel, tone: coverage.notVisited > 0 ? "text-red-600 dark:text-red-400" : "" },
            { label: "Coverage", value: `${coverage.coveragePct}%`, hint: "of shops visited", tone: "" },
          ].map((kpi) => (
            <div key={kpi.label} className="rounded-xl border bg-card px-3 py-2.5">
              <dt className="text-[0.6875rem] font-medium text-muted-foreground">{kpi.label}</dt>
              <dd className={`text-2xl font-semibold leading-tight tabular-nums ${kpi.tone}`}>{kpi.value}</dd>
              <dd className="truncate text-[0.6875rem] text-muted-foreground">{kpi.hint}</dd>
            </div>
          ))}
        </dl>
      )}

      {showShops && showHistory && (
        <div role="tablist" aria-label="Visits views" className="flex gap-5 border-b">
          {([
            { key: "shops", label: "Shops", count: scopedRetailers.length, icon: <Store className="w-4 h-4" /> },
            { key: "history", label: "History", count: historyVisits.length, icon: <ClipboardList className="w-4 h-4" /> },
          ] as const).map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeView === t.key}
              onClick={() => setView(t.key)}
              className={`-mb-px flex min-h-10 items-center gap-1.5 border-b-2 px-1 text-sm font-medium transition-colors ${
                activeView === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.icon}
              {t.label}
              <span className="rounded-full bg-muted px-1.5 text-[0.6875rem] tabular-nums text-muted-foreground">{t.count}</span>
            </button>
          ))}
        </div>
      )}

      {noneSelected && activeView && (
        <EmptyHint text="No salesman is selected. Open the salesmen filter above and tick at least one, or choose Check all." />
      )}

      {!noneSelected && activeView === "shops" && (
        <SalesmanVisitLog
          retailers={retailers}
          salesmen={salesmen}
          scopedRetailers={scopedRetailers}
          scopedVisits={scopedVisits}
          periodLabel={periodLabel}
          fromDate={fromDate}
          toDate={toDate}
          refresh={refresh}
          canCreate={canCreateVisit}
        />
      )}
      {!noneSelected && activeView === "history" && (
        <VisitLog
          visits={historyVisits}
          retailers={retailers}
          refresh={refresh}
          visitCounts={visitCounts}
          countPeriodLabel={countPeriodLabel}
          canDelete={canDeleteVisit}
          canExport={allowed("report.export")}
        />
      )}
    </div>
  );
}

function readSavedPeriod(key: string): { preset: VisitRangePreset; from: string; to: string } {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null") as { preset?: unknown; from?: unknown; to?: unknown } | null;
    const preset = (["today", "week", "month", "all", "custom"] as const).find((p) => p === saved?.preset);
    const text = (x: unknown) => (typeof x === "string" ? x : "");
    if (preset) return { preset, from: text(saved?.from), to: text(saved?.to) };
  } catch {
    /* fall back to this month */
  }
  return { preset: "month", from: "", to: "" };
}

/** The Visits period written out, e.g. "This month: 1 Dec 2026 – 6 Dec 2026". */
function periodTitle(preset: VisitRangePreset, from: string, to: string) {
  const day = (key: string) => formatAppDate(new Date(appDayStartMs(key)), { day: "numeric", month: "short", year: "numeric" });
  const dates = from && to ? (from === to ? day(from) : `${day(from)} – ${day(to)}`) : from ? `from ${day(from)}` : to ? `up to ${day(to)}` : "all dates";
  const name = { today: "Today", week: "This week", month: "This month", all: "All time", custom: "Custom" }[preset];
  return `${name}: ${dates}`;
}

/* ---------------- Shop coverage table ---------------- */
type ShopSortKey = "name" | "visits" | "last";
type ShopGroupBy = "none" | "city" | "visits";

const SHOP_ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_3.5rem_2.5rem] sm:grid-cols-[minmax(0,1fr)_5rem_6.5rem_5.5rem] lg:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_9.5rem_3rem_4rem_5.5rem] items-center gap-x-3 gap-y-0.5 lg:gap-x-2";

function formatShortDate(isoDate: string) {
  const d = new Date(`${isoDate}T00:00:00`);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString(undefined, sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "2-digit" });
}

function SalesmanVisitLog({
  retailers,
  salesmen,
  scopedRetailers,
  scopedVisits,
  periodLabel,
  fromDate,
  toDate,
  refresh,
  canCreate,
}: {
  /** Every retailer this user can see (for the Record dialog). */
  retailers: Retailer[];
  salesmen: Salesman[];
  /** Shops and visits belonging to the salesmen picked at the top of the Visits tab. */
  scopedRetailers: Retailer[];
  scopedVisits: Visit[];
  /** Words for the selected period, e.g. "this month". */
  periodLabel: string;
  /** Date range picked at the top of the Visits tab (yyyy-mm-dd, empty = open). */
  fromDate: string;
  toDate: string;
  refresh: () => void;
  canCreate: boolean;
}) {
  const [target, setTarget] = useState<Retailer | null>(null);
  const [countTarget, setCountTarget] = useState<Retailer | null>(null);
  const [openCities, setOpenCities] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState<ShopGroupBy>("none");
  const [visitBuckets, setVisitBuckets] = useState<VisitCountBucket[]>([...VISIT_COUNT_BUCKETS]);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: ShopSortKey; dir: "asc" | "desc" }>({ key: "visits", dir: "desc" });
  const toggleCity = (c: string) =>
    setOpenCities((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  const toggleSort = (key: ShopSortKey) =>
    setSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "name" ? "asc" : "desc" }
    );

  const salesmanNameById = useMemo(() => new Map(salesmen.map((s) => [s.id, s.name])), [salesmen]);

  const filteredVisits = useMemo(
    () => scopedVisits.filter((v) => isVisitInDateRange(v, fromDate, toDate)),
    [scopedVisits, fromDate, toDate]
  );

  const visitsPerRetailer = useMemo(
    () => countVisitsByRetailer(scopedRetailers, filteredVisits),
    [scopedRetailers, filteredVisits]
  );

  // "Last visit" ignores the date filter, so a shop skipped this month still shows when it was last seen.
  const lastVisit = useMemo(() => lastVisitByRetailer(scopedVisits), [scopedVisits]);
  const latestVisitRecord = useMemo(() => {
    const latest = new Map<string, Visit>();
    scopedVisits.forEach((visit) => {
      const current = latest.get(visit.retailerId);
      if (!current || visit.date.localeCompare(current.date) > 0) latest.set(visit.retailerId, visit);
    });
    return latest;
  }, [scopedVisits]);

  /** Shops matching the search box, in the chosen column order. */
  const matched = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = !q
      ? scopedRetailers
      : scopedRetailers.filter((r) =>
          [r.name, r.owner, r.city, r.area, r.phone, salesmanNameById.get(r.salesmanId ?? "")]
            .filter(Boolean)
            .some((s) => String(s).toLowerCase().includes(q))
        );
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...items].sort((a, b) => {
      let d = 0;
      if (sort.key === "visits") d = (visitsPerRetailer.get(a.id) ?? 0) - (visitsPerRetailer.get(b.id) ?? 0);
      else if (sort.key === "last") d = (lastVisit.get(a.id) ?? "").localeCompare(lastVisit.get(b.id) ?? "");
      else d = a.name.localeCompare(b.name);
      return d * dir || a.name.localeCompare(b.name);
    });
  }, [scopedRetailers, query, sort, visitsPerRetailer, lastVisit, salesmanNameById]);

  const toggleVisitBucket = (bucket: VisitCountBucket) => {
    setVisitBuckets((selected) => selected.includes(bucket)
      ? selected.filter((item) => item !== bucket)
      : [...selected, bucket]);
  };

  const cityGroups = useMemo(() => {
    const groups = new Map<string, Retailer[]>();
    matched.forEach((r) => {
      const key = normalizeCity((r.city || "").trim() || "Unassigned city");
      const list = groups.get(key) || [];
      list.push(r);
      groups.set(key, list);
    });
    return Array.from(groups.entries())
      .map(([city, list]) => {
        let single = 0, multiple = 0, notVisited = 0;
        list.forEach((r) => {
          const n = visitsPerRetailer.get(r.id) || 0;
          if (n === 0) notVisited++;
          else if (n === 1) single++;
          else multiple++;
        });
        return { city, list, total: list.length, single, multiple, notVisited };
      })
      .sort((a, b) => a.city.localeCompare(b.city));
  }, [matched, visitsPerRetailer]);

  const visitCountGroups = useMemo(() => {
    const buckets: VisitCountBucket[] = ["5+", "4", "3", "2", "1", "0"];
    return buckets
      .filter((bucket) => visitBuckets.includes(bucket))
      .map((bucket) => ({
        bucket,
        items: matched.filter((r) => visitCountBucket(visitsPerRetailer.get(r.id) ?? 0) === bucket),
      }))
      .filter((group) => group.items.length > 0);
  }, [matched, visitBuckets, visitsPerRetailer]);

  const visitsForCountTarget = useMemo(() => countTarget
    ? filteredVisits.filter((visit) => visit.retailerId === countTarget.id).sort((a, b) => b.date.localeCompare(a.date))
    : [], [countTarget, filteredVisits]);

  const shownCount =
    groupBy === "visits" ? visitCountGroups.reduce((sum, g) => sum + g.items.length, 0) : matched.length;

  const sortHeader = (key: ShopSortKey, label: string, className = "inline-flex") => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      aria-label={`Sort by ${label.toLowerCase()}`}
      className={`min-h-8 items-center gap-1 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:text-foreground ${className}`}
    >
      {label}
      {sort.key === key
        ? <ChevronDown className={`h-3 w-3 ${sort.dir === "asc" ? "rotate-180" : ""}`} />
        : <ArrowUpDown className="h-3 w-3 opacity-40" />}
    </button>
  );

  const tableHead = (
    <div className={`${SHOP_ROW_GRID} border-b bg-muted/40 px-3`}>
      {sortHeader("name", "Shop")}
      {["City · Area", "Salesman", "Purpose", "Outcome"].map((label) => (
        <span key={label} className="hidden text-[0.6875rem] font-medium text-muted-foreground lg:block">{label}</span>
      ))}
      {sortHeader("visits", "Visits", "inline-flex justify-self-center")}
      {sortHeader("last", "Last visit", "hidden sm:inline-flex")}
      <span aria-hidden="true" />
    </div>
  );

  const renderRetailerRow = (r: Retailer) => {
    const n = visitsPerRetailer.get(r.id) || 0;
    const pill =
      n === 0
        ? "border-red-500/25 bg-red-500/10 text-red-700 dark:text-red-300"
        : n === 1
          ? "border-yellow-500/30 bg-yellow-500/15 text-yellow-800 dark:text-yellow-300"
          : "border-green-500/25 bg-green-500/10 text-green-700 dark:text-green-300";
    const last = lastVisit.get(r.id);
    const lastRecord = latestVisitRecord.get(r.id);
    const lastText = last ? formatShortDate(last) : "Never";
    const salesmanName = salesmanNameById.get(r.salesmanId ?? "") ?? "Unassigned";
    const lastBy = lastRecord ? lastRecord.salesman || "Unassigned" : "";
    // The shop's own city and area; "order-*" lines the cells up as one row on desktop.
    return (
      <li key={r.id} className={`${SHOP_ROW_GRID} px-3 py-2 transition-colors hover:bg-muted/40`}>
        <div className="order-1 flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium" title={r.name}>{r.name}</span>
          {r.category && <CategoryBadge category={r.category} />}
        </div>
        <button
          type="button"
          onClick={() => setCountTarget(r)}
          title="View visit dates"
          aria-label={`${n} visit${n === 1 ? "" : "s"} for ${r.name} ${periodLabel}; view dates`}
          className={`order-2 min-h-8 min-w-10 justify-self-center rounded-full border px-2.5 text-xs font-semibold tabular-nums transition-opacity hover:opacity-80 lg:order-6 ${pill}`}
        >
          {n}
        </button>
        <span className={`order-3 hidden text-xs tabular-nums sm:block lg:order-7 ${last ? "text-muted-foreground" : "text-muted-foreground/60"}`}>
          {lastText}
        </span>
        {canCreate ? (
          <Button
            size="sm"
            variant="outline"
            className="order-4 h-9 w-9 justify-self-end px-0 text-xs sm:w-auto sm:px-2.5 lg:order-8"
            onClick={() => setTarget(r)}
            aria-label={`Record visit for ${r.name}`}
          >
            <Plus className="w-3.5 h-3.5 sm:mr-1" /> <span className="hidden sm:inline">Record</span>
          </Button>
        ) : (
          <span className="order-4 lg:order-8" aria-hidden="true" />
        )}
        <div className="order-5 col-span-full flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted-foreground lg:contents">
          <PlaceText city={visitCity(undefined, r)} area={visitArea(undefined, r)} className="lg:order-2" />
          <span className="lg:hidden">·</span>
          <div className="min-w-0 lg:order-3">
            <div className="truncate" title="Assigned salesman">{salesmanName}</div>
            {lastBy && <div className="hidden text-[0.625rem] lg:block">Last visit by {lastBy}</div>}
          </div>
        </div>
        <div className="order-6 col-span-full flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-muted-foreground lg:contents">
          <span className={`order-2 truncate lg:order-4 ${lastRecord ? "" : "hidden lg:block"}`}>
            {lastRecord ? lastRecord.purpose || "Visit" : "—"}
          </span>
          <span className={`order-1 shrink-0 lg:order-5 ${lastRecord ? "" : "hidden lg:block"}`}>
            {lastRecord ? <OutcomeBadge outcome={lastRecord.outcome} /> : "—"}
          </span>
          <span className="order-3 truncate lg:hidden">
            {lastRecord ? (
              <>
                <span className="sm:hidden">· {lastText} </span>· by {lastBy}
              </>
            ) : "Never visited"}
          </span>
        </div>
      </li>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shop, city, area, salesman"
            aria-label="Search shops"
            className="pl-9 h-9"
          />
        </div>
        <div role="group" aria-label="Group shops by" className="inline-flex rounded-lg border bg-background p-0.5">
          {([
            { key: "none", label: "List", icon: <ListChecks className="w-3.5 h-3.5" /> },
            { key: "city", label: "By city", icon: <MapPin className="w-3.5 h-3.5" /> },
            { key: "visits", label: "By visit count", icon: <Repeat2 className="w-3.5 h-3.5" /> },
          ] as const).map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={groupBy === option.key}
              onClick={() => setGroupBy(option.key)}
              className={`flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
                groupBy === option.key ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {option.icon}
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {groupBy === "visits" && (
        <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <legend className="sr-only">Number of visits</legend>
          <span className="text-[0.6875rem] font-medium text-muted-foreground">Show shops with</span>
          {VISIT_COUNT_BUCKETS.map((bucket) => (
            <label key={bucket} className="flex items-center gap-1.5 text-xs cursor-pointer">
              <Checkbox checked={visitBuckets.includes(bucket)} onCheckedChange={() => toggleVisitBucket(bucket)} />
              {bucket === "5+" ? "5+ visits" : `${bucket} ${bucket === "1" ? "visit" : "visits"}`}
            </label>
          ))}
        </fieldset>
      )}

      {shownCount === 0 ? (
        <EmptyHint
          text={
            scopedRetailers.length === 0
              ? "No shops linked yet. Assign retailers to a salesman in the Team tab."
              : "No shops match this search and these filters."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          {tableHead}
          {groupBy === "none" && <ul className="divide-y">{matched.map(renderRetailerRow)}</ul>}

          {groupBy === "visits" &&
            visitCountGroups.map((g) => (
              <section key={g.bucket} className="border-b last:border-b-0">
                <h3 className="flex items-center justify-between bg-muted/30 px-3 py-1.5 text-xs font-semibold">
                  <span>{g.bucket === "5+" ? "5 or more visits" : `${g.bucket} ${g.bucket === "1" ? "visit" : "visits"}`}</span>
                  <span className="font-normal text-muted-foreground tabular-nums">{g.items.length} shop{g.items.length === 1 ? "" : "s"}</span>
                </h3>
                <ul className="divide-y border-t">{g.items.map(renderRetailerRow)}</ul>
              </section>
            ))}

          {groupBy === "city" &&
            cityGroups.map((g) => {
              const isOpen = openCities.includes(g.city);
              const visited = g.single + g.multiple;
              return (
                <section key={g.city} className="border-b last:border-b-0">
                  <button
                    type="button"
                    onClick={() => toggleCity(g.city)}
                    aria-expanded={isOpen}
                    className="grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/40"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
                      <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate">{g.city}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-[0.6875rem] tabular-nums text-muted-foreground">
                      <span
                        className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-muted sm:flex"
                        title={`${g.multiple} visited 2+ times, ${g.single} visited once, ${g.notVisited} not visited`}
                      >
                        <span className="h-full bg-green-500" style={{ width: `${(g.multiple / (g.total || 1)) * 100}%` }} />
                        <span className="h-full bg-yellow-500" style={{ width: `${(g.single / (g.total || 1)) * 100}%` }} />
                        <span className="h-full bg-red-500" style={{ width: `${(g.notVisited / (g.total || 1)) * 100}%` }} />
                      </span>
                      <span>{visited}/{g.total} visited</span>
                      {g.notVisited > 0 && (
                        <span className="rounded-full border border-red-500/25 bg-red-500/10 px-1.5 py-0.5 font-medium text-red-700 dark:text-red-300">
                          {g.notVisited} not visited
                        </span>
                      )}
                    </span>
                  </button>
                  {isOpen && <ul className="divide-y border-t">{g.list.map(renderRetailerRow)}</ul>}
                </section>
              );
            })}
        </div>
      )}

      {shownCount > 0 && (
        <p className="text-[0.6875rem] text-muted-foreground">
          {shownCount} of {scopedRetailers.length} shop{scopedRetailers.length === 1 ? "" : "s"} · visit counts are {periodLabel} · tap a count to see the dates
        </p>
      )}

      <Dialog open={canCreate && !!target} onOpenChange={(o) => !o && setTarget(null)}>
        {target && canCreate && (
          <VisitDialog
            retailers={retailers}
            presetRetailer={target}
            canCreate={canCreate}
            onSaved={() => { refresh(); setTarget(null); }}
          />
        )}
      </Dialog>

      <Dialog open={!!countTarget} onOpenChange={(open) => !open && setCountTarget(null)}>
        <DialogContent className="w-[calc(100%-1rem)] max-w-sm rounded-xl">
          <DialogHeader>
            <DialogTitle>{countTarget?.name} · visit dates</DialogTitle>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">
            {visitsForCountTarget.length} visit{visitsForCountTarget.length === 1 ? "" : "s"}
            {fromDate || toDate ? ` in selected period${fromDate ? ` from ${fromDate}` : ""}${toDate ? ` to ${toDate}` : ""}` : " recorded"}.
          </p>
          {visitsForCountTarget.length ? (
            <ul className="max-h-72 overflow-y-auto divide-y rounded-lg border">
              {visitsForCountTarget.map((visit) => (
                <li key={visit.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{localDateFromKey(appDateKey(visit.date)).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</div>
                    <PlaceText city={visitCity(visit, countTarget ?? undefined)} area={visitArea(visit, countTarget ?? undefined)} />
                    <div className="text-[0.6875rem] text-muted-foreground truncate">{visit.salesman || "Unassigned"} · {visit.purpose}</div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge status={visit.visitStatus} />
                    <OutcomeBadge outcome={visit.outcome} />
                  </div>
                </li>
              ))}
            </ul>
          ) : <EmptyHint text="No visits in this date range." />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";

type Assignment = {
  id: string;
  workerId: string;
  workerName: string;
  amount: string | number;
};

type WorkDay = {
  id: string;
  campaignId: string;
  date: string;
  tons: string | number;
  price: string | number;
  total: string | number;
  assignments: Assignment[];
};

type Worker = {
  id: string;
  name: string;
};

type Campaign = {
  id: string;
  name: string;
  startDate: string;
  product: string;
  price: string | number;
  status: "active" | "closed";
  workers: Worker[];
  days: WorkDay[];
};

const money = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});
const numeric = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });

function todayIso() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function shortDate(value: string) {
  return new Date(value).toISOString().slice(0, 10);
}

function n(value: string | number) {
  return Number(value || 0);
}

function campaignTotals(campaign?: Campaign) {
  const workers = new Map(
    campaign?.workers.map((worker) => [worker.id, { ...worker, total: 0, days: 0 }]) || [],
  );
  let tons = 0;
  let gross = 0;

  campaign?.days.forEach((day) => {
    tons += n(day.tons);
    gross += n(day.total);
    day.assignments.forEach((assignment) => {
      const current = workers.get(assignment.workerId);
      if (current) {
        current.total += n(assignment.amount);
        current.days += 1;
      }
    });
  });

  return {
    tons,
    gross,
    workers: [...workers.values()].sort((a, b) => b.total - a.total),
  };
}

export default function TonelaxApp({ initialLoggedIn }: { initialLoggedIn: boolean }) {
  const [loggedIn, setLoggedIn] = useState(initialLoggedIn);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [activeView, setActiveView] = useState("home");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [workDate, setWorkDate] = useState(todayIso());
  const [tons, setTons] = useState("");
  const [attendance, setAttendance] = useState<string[]>([]);
  const [reportDayId, setReportDayId] = useState("");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyStatus, setHistoryStatus] = useState("all");
  const [historyProduct, setHistoryProduct] = useState("all");
  const [historyWorker, setHistoryWorker] = useState("all");
  const [historyCampaignId, setHistoryCampaignId] = useState("");

  const selectedCampaign = campaigns.find((campaign) => campaign.id === selectedCampaignId) || campaigns[0];
  const selectedCampaignClosed = selectedCampaign?.status === "closed";
  const totals = useMemo(() => campaignTotals(selectedCampaign), [selectedCampaign]);
  const selectedDay = selectedCampaign?.days.find((day) => shortDate(day.date) === workDate);
  const reportDay = selectedCampaign?.days.find((day) => day.id === reportDayId) || selectedCampaign?.days[0];
  const products = useMemo(() => [...new Set(campaigns.map((campaign) => campaign.product))].sort(), [campaigns]);
  const workers = useMemo(
    () => [...new Set(campaigns.flatMap((campaign) => campaign.workers.map((worker) => worker.name)))].sort(),
    [campaigns],
  );
  const historyCampaigns = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    return campaigns.filter((campaign) => {
      const totals = campaignTotals(campaign);
      const text = [
        campaign.name,
        campaign.product,
        campaign.status,
        ...campaign.workers.map((worker) => worker.name),
        ...campaign.days.map((day) => shortDate(day.date)),
      ].join(" ").toLowerCase();
      const matchesQuery = !query || text.includes(query);
      const matchesStatus = historyStatus === "all" || campaign.status === historyStatus;
      const matchesProduct = historyProduct === "all" || campaign.product === historyProduct;
      const matchesWorker = historyWorker === "all" || campaign.workers.some((worker) => worker.name === historyWorker);
      return matchesQuery && matchesStatus && matchesProduct && matchesWorker && totals;
    });
  }, [campaigns, historyProduct, historyQuery, historyStatus, historyWorker]);
  const historyCampaign = historyCampaigns.find((campaign) => campaign.id === historyCampaignId) || historyCampaigns[0];

  useEffect(() => {
    if (loggedIn) void loadCampaigns();
  }, [loggedIn]);

  useEffect(() => {
    if (!selectedCampaignId && campaigns[0]) setSelectedCampaignId(campaigns[0].id);
  }, [campaigns, selectedCampaignId]);

  useEffect(() => {
    if (selectedDay) {
      setTons(String(n(selectedDay.tons)));
      setAttendance(selectedDay.assignments.map((assignment) => assignment.workerId));
    } else {
      setTons("");
      setAttendance([]);
    }
  }, [selectedCampaignId, workDate, selectedDay?.id]);

  useEffect(() => {
    setReportDayId(selectedCampaign?.days[0]?.id || "");
  }, [selectedCampaign?.id, selectedCampaign?.days.length]);

  useEffect(() => {
    setHistoryCampaignId(historyCampaigns[0]?.id || "");
  }, [historyCampaigns]);

  async function loadCampaigns() {
    const response = await fetch("/api/campaigns");
    if (response.status === 401) {
      setLoggedIn(false);
      return;
    }
    const data = await response.json();
    setCampaigns(data.campaigns || []);
  }

  function notify(text: string) {
    setMessage(text);
    window.setTimeout(() => setMessage(""), 2800);
  }

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: form.get("username"),
        password: form.get("password"),
      }),
    });
    if (!response.ok) return notify("Usuario o clave incorrecta.");
    setLoggedIn(true);
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    setLoggedIn(false);
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    const response = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form.entries())),
    });
    setLoading(false);
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      return notify(data?.error || "Revisa los datos de la campana.");
    }
    const data = await response.json();
    setSelectedCampaignId(data.campaign.id);
    setModalOpen(false);
    event.currentTarget.reset();
    await loadCampaigns();
    setActiveView("day");
    notify("Campana creada.");
  }

  async function saveDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCampaign) return notify("Crea o selecciona una campana.");
    if (selectedCampaignClosed) return notify("No se puede registrar una jornada en una campana cerrada.");
    if (!attendance.length) return notify("Selecciona la asistencia del dia.");
    setLoading(true);
    const response = await fetch("/api/days", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        campaignId: selectedCampaign.id,
        date: workDate,
        tons,
        workerIds: attendance,
      }),
    });
    setLoading(false);
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      return notify(data?.error || "No se pudo guardar la jornada.");
    }
    await loadCampaigns();
    notify(selectedDay ? "Jornada actualizada." : "Jornada guardada.");
  }

  async function setCampaignStatus(campaign: Campaign) {
    await fetch(`/api/campaigns/${campaign.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: campaign.status === "closed" ? "active" : "closed" }),
    });
    await loadCampaigns();
  }

  async function deleteCampaign(campaign: Campaign) {
    if (!confirm(`Eliminar la campana ${campaign.name} y todas sus jornadas?`)) return;
    await fetch(`/api/campaigns/${campaign.id}`, { method: "DELETE" });
    setSelectedCampaignId("");
    await loadCampaigns();
    notify("Campana eliminada.");
  }

  function toggleWorker(workerId: string) {
    setAttendance((current) =>
      current.includes(workerId) ? current.filter((id) => id !== workerId) : [...current, workerId],
    );
  }

  function calculatedDay() {
    if (!selectedCampaign) return { total: 0, amount: 0 };
    const total = n(tons) * n(selectedCampaign.price);
    return { total, amount: attendance.length ? total / attendance.length : 0 };
  }

  function downloadCsv(name: string, rows: Array<Array<string | number>>) {
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  function printReport(kind: "daily" | "global") {
    const target = kind === "daily" ? document.getElementById("dailyReport") : document.getElementById("globalReport");
    if (!target) return notify("No hay reporte para imprimir.");
    const win = window.open("", "_blank");
    if (!win) return notify("Permite ventanas emergentes para imprimir.");
    win.document.write(`<!doctype html><html><head><title>Tonelax</title><style>${document.querySelector("style")?.textContent || ""}body{background:#fff;color:#111;padding:24px}.panel,.tableWrap{background:#fff;color:#111;border-color:#aaa;box-shadow:none}th{background:#eee;color:#111}.metric strong{color:#111}</style></head><body>${target.innerHTML}</body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  if (!loggedIn) {
    return (
      <main className="loginShell">
        <form className="loginPanel" onSubmit={submitLogin}>
          <Brand large />
          <label>
            Usuario
            <input name="username" defaultValue="supervisor" autoComplete="username" required />
          </label>
          <label>
            Clave
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="btn primary full">Entrar</button>
          <p className="muted">Acceso inicial: supervisor / tonelax2026. Luego se cambia en variables de entorno.</p>
        </form>
        <Toast message={message} />
      </main>
    );
  }

  const dayCalc = calculatedDay();
  const allTotals = campaigns.reduce(
    (acc, campaign) => {
      const current = campaignTotals(campaign);
      acc.tons += current.tons;
      acc.gross += current.gross;
      return acc;
    },
    { tons: 0, gross: 0 },
  );

  return (
    <>
      <header>
        <Brand />
        <button className="btn ghost" onClick={logout}>
          Salir
        </button>
      </header>

      <main className="app">
        {activeView === "home" && (
          <section>
            <Head title="Inicio" text="Resumen general de campanas y jornadas de trabajo.">
              <button className="btn primary" onClick={() => setModalOpen(true)}>
                Crear campana
              </button>
            </Head>
            <div className="grid">
              <Metric label="Campanas" value={campaigns.length} />
              <Metric label="Toneladas trabajadas" value={numeric.format(allTotals.tons)} />
              <Metric label="Asignacion total" value={money.format(allTotals.gross)} />
            </div>
            <div className="split">
              <Panel title="Campanas activas">
                <CampaignList
                  campaigns={campaigns.filter((campaign) => campaign.status !== "closed")}
                  onUse={(id) => {
                    setSelectedCampaignId(id);
                    setActiveView("day");
                  }}
                />
              </Panel>
              <Panel title="Ultimas jornadas">
                <div className="list">
                  {campaigns
                    .flatMap((campaign) => campaign.days.map((day) => ({ ...day, campaignName: campaign.name })))
                    .sort((a, b) => b.date.localeCompare(a.date))
                    .slice(0, 5)
                    .map((day) => (
                      <div className="item" key={day.id}>
                        <strong>{shortDate(day.date)}</strong>
                        <span>{day.campaignName}</span>
                        <span>{numeric.format(n(day.tons))} ton</span>
                        <b>{money.format(n(day.total))}</b>
                      </div>
                    ))}
                  {!campaigns.some((campaign) => campaign.days.length) && <Empty text="Aun no hay jornadas guardadas." />}
                </div>
              </Panel>
            </div>
          </section>
        )}

        {activeView === "campaigns" && (
          <section>
            <Head title="Campanas" text="Administra campanas, trabajadores registrados e historial.">
              <button className="btn primary" onClick={() => setModalOpen(true)}>
                Crear campana
              </button>
            </Head>
            <div className="list">
              {campaigns.map((campaign) => {
                const current = campaignTotals(campaign);
                return (
                  <article className="panel campaign" key={campaign.id}>
                    <div>
                      <h3>{campaign.name}</h3>
                      <p>
                        {campaign.product} - Inicio {shortDate(campaign.startDate)} - {money.format(n(campaign.price))} por ton
                      </p>
                      <p>
                        {numeric.format(current.tons)} ton - {money.format(current.gross)} asignados - {campaign.workers.length} trabajadores
                      </p>
                    </div>
                    <div className="workerLine">{campaign.workers.map((worker) => worker.name).join(" - ")}</div>
                    <div className="actions">
                      <button className="btn" onClick={() => { setSelectedCampaignId(campaign.id); setActiveView("day"); }}>
                        Jornada
                      </button>
                      <button className="btn ghost" onClick={() => setCampaignStatus(campaign)}>
                        {campaign.status === "closed" ? "Reabrir" : "Cerrar"}
                      </button>
                      <button className="btn danger" onClick={() => deleteCampaign(campaign)}>
                        Eliminar
                      </button>
                    </div>
                  </article>
                );
              })}
              {!campaigns.length && <Empty text="Crea la primera campana para empezar." />}
            </div>
          </section>
        )}

        {activeView === "day" && (
          <section>
            <Head title="Jornada diaria" text="Toneladas del dia por precio de tonelada, dividido entre asistentes." />
            <div className="workGrid">
              <form className="panel dayForm" onSubmit={saveDay}>
                <label>
                  Campana
                  <select value={selectedCampaign?.id || ""} onChange={(event) => setSelectedCampaignId(event.target.value)}>
                    {campaigns.map((campaign) => (
                      <option value={campaign.id} key={campaign.id}>
                        {campaign.name} - {campaign.product}{campaign.status === "closed" ? " - cerrada" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedCampaignClosed && (
                  <div className="warningBox">
                    Esta campana esta cerrada. Puedes consultar sus reportes, pero no registrar nuevas jornadas.
                  </div>
                )}
                <div className="formPair">
                  <label>
                    Fecha
                    <input type="date" value={workDate} onChange={(event) => setWorkDate(event.target.value)} />
                  </label>
                  <label>
                    Toneladas
                    <input value={tons} onChange={(event) => setTons(event.target.value)} type="number" min="0" step="0.01" inputMode="decimal" required />
                  </label>
                </div>
                <div className="actions attendanceActions">
                  <button className="btn ghost" type="button" onClick={() => setAttendance(selectedCampaign?.workers.map((w) => w.id) || [])}>
                    Todos
                  </button>
                  <button className="btn ghost" type="button" onClick={() => setAttendance([])}>
                    Limpiar
                  </button>
                </div>
                <div className="workerGrid">
                  {selectedCampaign?.workers.map((worker) => (
                    <button
                      className={`workerToggle ${attendance.includes(worker.id) ? "present" : ""}`}
                      key={worker.id}
                      type="button"
                      onClick={() => toggleWorker(worker.id)}
                    >
                      {worker.name}
                    </button>
                  ))}
                </div>
                <div className="calcBox">
                  <span>{attendance.length} asistentes</span>
                  <strong>{money.format(dayCalc.amount)} por trabajador</strong>
                  <span>Total del dia: {money.format(dayCalc.total)}</span>
                </div>
                <button className="btn primary full saveButton" disabled={loading || !selectedCampaign || selectedCampaignClosed}>
                  Guardar jornada
                </button>
              </form>
              <div className="stack">
                <Panel title="Asignacion del dia">
                  {selectedDay ? (
                    <DataTable headers={["Trabajador", "Asignacion"]} rows={selectedDay.assignments.map((a) => [a.workerName, money.format(n(a.amount))])} />
                  ) : (
                    <Empty text="No hay jornada guardada para esta fecha." />
                  )}
                </Panel>
                <Panel title="Acumulado de campana">
                  <DataTable headers={["Trabajador", "Dias", "Acumulado"]} rows={totals.workers.map((w) => [w.name, w.days, money.format(w.total)])} />
                </Panel>
              </div>
            </div>
          </section>
        )}

        {activeView === "history" && (
          <section>
            <Head title="Historial" text="Consulta campanas por estado, producto, trabajador o fecha." />
            <div className="panel historyFilters">
              <label>
                Buscar
                <input
                  value={historyQuery}
                  onChange={(event) => setHistoryQuery(event.target.value)}
                  placeholder="Nombre, trabajador, producto o fecha"
                />
              </label>
              <label>
                Estado
                <select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)}>
                  <option value="all">Todas</option>
                  <option value="active">Activas</option>
                  <option value="closed">Cerradas</option>
                </select>
              </label>
              <label>
                Producto
                <select value={historyProduct} onChange={(event) => setHistoryProduct(event.target.value)}>
                  <option value="all">Todos</option>
                  {products.map((product) => (
                    <option key={product} value={product}>{product}</option>
                  ))}
                </select>
              </label>
              <label>
                Trabajador
                <select value={historyWorker} onChange={(event) => setHistoryWorker(event.target.value)}>
                  <option value="all">Todos</option>
                  {workers.map((worker) => (
                    <option key={worker} value={worker}>{worker}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="historyLayout">
              <section className="historyList">
                {historyCampaigns.map((campaign) => {
                  const current = campaignTotals(campaign);
                  return (
                    <button
                      className={`historyCard ${historyCampaign?.id === campaign.id ? "active" : ""}`}
                      key={campaign.id}
                      onClick={() => setHistoryCampaignId(campaign.id)}
                      type="button"
                    >
                      <span className={`pill ${campaign.status === "closed" ? "closed" : ""}`}>
                        {campaign.status === "closed" ? "Cerrada" : "Activa"}
                      </span>
                      <strong>{campaign.name}</strong>
                      <span>{campaign.product} - Inicio {shortDate(campaign.startDate)}</span>
                      <span>{numeric.format(current.tons)} ton - {money.format(current.gross)} - {campaign.days.length} jornadas</span>
                    </button>
                  );
                })}
                {!historyCampaigns.length && <Empty text="No hay campanas que coincidan con los filtros." />}
              </section>

              <section className="panel historyDetail">
                {historyCampaign ? (
                  <HistoryDetail
                    campaign={historyCampaign}
                    onGoDay={() => {
                      setSelectedCampaignId(historyCampaign.id);
                      setActiveView("day");
                    }}
                    onGoReports={() => {
                      setSelectedCampaignId(historyCampaign.id);
                      setActiveView("reports");
                    }}
                  />
                ) : (
                  <Empty text="Selecciona una campana del historial." />
                )}
              </section>
            </div>
          </section>
        )}

        {activeView === "reports" && (
          <section>
            <Head title="Reportes" text="Exporta reportes diarios y globales en PDF o Excel." />
            <div className="panel noPrint">
              <label>
                Campana
                <select value={selectedCampaign?.id || ""} onChange={(event) => setSelectedCampaignId(event.target.value)}>
                  {campaigns.map((campaign) => (
                    <option key={campaign.id} value={campaign.id}>
                      {campaign.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Jornada diaria
                <select value={reportDay?.id || ""} onChange={(event) => setReportDayId(event.target.value)}>
                  {selectedCampaign?.days.map((day) => (
                    <option key={day.id} value={day.id}>
                      {shortDate(day.date)} - {numeric.format(n(day.tons))} ton
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                <button className="btn primary" onClick={() => printReport("daily")}>PDF diario</button>
                <button className="btn" onClick={() => exportDaily(selectedCampaign, reportDay, downloadCsv)}>Excel diario</button>
                <button className="btn primary" onClick={() => printReport("global")}>PDF global</button>
                <button className="btn" onClick={() => exportGlobal(selectedCampaign, downloadCsv)}>Excel global</button>
              </div>
            </div>
            <div className="reports">
              <ReportDaily campaign={selectedCampaign} day={reportDay} />
              <ReportGlobal campaign={selectedCampaign} />
            </div>
          </section>
        )}
      </main>

      <nav>
        {[
          ["home", "Inicio", "I"],
          ["campaigns", "Campanas", "C"],
          ["history", "Historial", "H"],
          ["day", "Jornada", "J"],
          ["reports", "Reportes", "R"],
        ].map(([id, label, icon]) => (
          <button className={activeView === id ? "active" : ""} key={id} onClick={() => setActiveView(id)}>
            <b>{icon}</b>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {modalOpen && (
        <div className="modal">
          <form className="modalPanel" onSubmit={createCampaign}>
            <h2>Nueva campana</h2>
            <label>
              Nombre de la campana
              <input name="name" placeholder="Barco Atlantico 01" required />
            </label>
            <label>
              Fecha de inicio
              <input name="startDate" type="date" defaultValue={todayIso()} required />
            </label>
            <label>
              Tipo de producto
              <input name="product" placeholder="Maiz, carbon, fertilizante" required />
            </label>
            <label>
              Precio por tonelada
              <input name="price" type="number" min="0" step="0.01" inputMode="decimal" required />
            </label>
            <label>
              Trabajadores de produccion
              <textarea name="workers" placeholder={"Un trabajador por linea\nCarlos Perez\nAna Gomez\nLuis Rojas"} required />
            </label>
            <div className="actions">
              <button className="btn ghost" type="button" onClick={() => setModalOpen(false)}>
                Cancelar
              </button>
              <button className="btn primary" disabled={loading}>
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
      <Toast message={message} />
    </>
  );
}

function Brand({ large = false }: { large?: boolean }) {
  return (
    <div className={`brand ${large ? "large" : ""}`}>
      <div className="mark">T</div>
      <div>
        <h1>Tonelax</h1>
        <p>Sistema de destajo por tonelada</p>
      </div>
    </div>
  );
}

function Head({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="head">
      <div>
        <h2>{title}</h2>
        <p>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="panel metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel">
      <h3>{title}</h3>
      {children}
    </section>
  );
}

function CampaignList({ campaigns, onUse }: { campaigns: Campaign[]; onUse: (id: string) => void }) {
  if (!campaigns.length) return <Empty text="No hay campanas activas." />;
  return (
    <div className="list">
      {campaigns.map((campaign) => {
        const totals = campaignTotals(campaign);
        return (
          <div className="item" key={campaign.id}>
            <strong>{campaign.name}</strong>
            <span>
              {campaign.product} - {numeric.format(totals.tons)} ton - {money.format(totals.gross)}
            </span>
            <button className="btn" onClick={() => onUse(campaign.id)}>
              Usar
            </button>
          </div>
        );
      })}
    </div>
  );
}

function DataTable({ headers, rows }: { headers: string[]; rows: Array<Array<string | number>> }) {
  return (
    <div className="tableWrap">
      <table>
        <thead>
          <tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, cellIndex) => <td data-label={headers[cellIndex]} key={cellIndex}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="empty">{text}</div>;
}

function Toast({ message }: { message: string }) {
  return message ? <div className="toast">{message}</div> : null;
}

function ReportDaily({ campaign, day }: { campaign?: Campaign; day?: WorkDay }) {
  if (!campaign || !day) return <section id="dailyReport" className="panel"><Empty text="Guarda una jornada para ver el reporte diario." /></section>;
  return (
    <section id="dailyReport" className="panel">
      <h2>Reporte diario - {campaign.name}</h2>
      <p>
        {shortDate(day.date)} - {campaign.product} - {money.format(n(campaign.price))} por tonelada
      </p>
      <div className="grid">
        <Metric label="Toneladas" value={numeric.format(n(day.tons))} />
        <Metric label="Total dia" value={money.format(n(day.total))} />
        <Metric label="Asistentes" value={day.assignments.length} />
      </div>
      <DataTable headers={["Trabajador", "Asignacion"]} rows={day.assignments.map((a) => [a.workerName, money.format(n(a.amount))])} />
    </section>
  );
}

function ReportGlobal({ campaign }: { campaign?: Campaign }) {
  if (!campaign) return <section id="globalReport" className="panel"><Empty text="Selecciona una campana." /></section>;
  const totals = campaignTotals(campaign);
  return (
    <section id="globalReport" className="panel">
      <h2>Reporte global - {campaign.name}</h2>
      <p>
        {campaign.product} - Inicio {shortDate(campaign.startDate)} - {money.format(n(campaign.price))} por tonelada
      </p>
      <div className="grid">
        <Metric label="Toneladas" value={numeric.format(totals.tons)} />
        <Metric label="Asignacion global" value={money.format(totals.gross)} />
        <Metric label="Jornadas" value={campaign.days.length} />
      </div>
      <h3>Acumulado por trabajador</h3>
      <DataTable headers={["Trabajador", "Dias asistidos", "Acumulado"]} rows={totals.workers.map((w) => [w.name, w.days, money.format(w.total)])} />
      <h3>Jornadas</h3>
      <DataTable headers={["Fecha", "Toneladas", "Total", "Asistentes"]} rows={campaign.days.map((day) => [shortDate(day.date), numeric.format(n(day.tons)), money.format(n(day.total)), day.assignments.length])} />
    </section>
  );
}

function HistoryDetail({
  campaign,
  onGoDay,
  onGoReports,
}: {
  campaign: Campaign;
  onGoDay: () => void;
  onGoReports: () => void;
}) {
  const totals = campaignTotals(campaign);
  const firstDay = campaign.days[0];
  const lastDay = campaign.days.at(-1);

  return (
    <>
      <div className="historyDetailHead">
        <div>
          <span className={`pill ${campaign.status === "closed" ? "closed" : ""}`}>
            {campaign.status === "closed" ? "Cerrada" : "Activa"}
          </span>
          <h3>{campaign.name}</h3>
          <p>
            {campaign.product} - Inicio {shortDate(campaign.startDate)} - {money.format(n(campaign.price))} por tonelada
          </p>
        </div>
        <div className="actions">
          <button className="btn" onClick={onGoDay}>Ver jornada</button>
          <button className="btn primary" onClick={onGoReports}>Reportes</button>
        </div>
      </div>

      <div className="grid compactMetrics">
        <Metric label="Toneladas" value={numeric.format(totals.tons)} />
        <Metric label="Asignacion" value={money.format(totals.gross)} />
        <Metric label="Jornadas" value={campaign.days.length} />
      </div>

      <div className="historyMeta">
        <div><b>Primer dia</b><span>{firstDay ? shortDate(firstDay.date) : "Sin jornadas"}</span></div>
        <div><b>Ultimo dia</b><span>{lastDay ? shortDate(lastDay.date) : "Sin jornadas"}</span></div>
        <div><b>Trabajadores</b><span>{campaign.workers.length}</span></div>
      </div>

      <h3>Jornadas registradas</h3>
      {campaign.days.length ? (
        <DataTable
          headers={["Fecha", "Toneladas", "Total", "Asistentes"]}
          rows={campaign.days.map((day) => [
            shortDate(day.date),
            numeric.format(n(day.tons)),
            money.format(n(day.total)),
            day.assignments.length,
          ])}
        />
      ) : (
        <Empty text="Esta campana todavia no tiene jornadas." />
      )}

      <h3>Acumulado por trabajador</h3>
      <DataTable
        headers={["Trabajador", "Dias", "Acumulado"]}
        rows={totals.workers.map((worker) => [worker.name, worker.days, money.format(worker.total)])}
      />
    </>
  );
}

function exportDaily(campaign: Campaign | undefined, day: WorkDay | undefined, download: (name: string, rows: Array<Array<string | number>>) => void) {
  if (!campaign || !day) return;
  download(`tonelax-diario-${shortDate(day.date)}.csv`, [
    ["Campana", campaign.name],
    ["Producto", campaign.product],
    ["Fecha", shortDate(day.date)],
    ["Toneladas", n(day.tons)],
    ["Total", n(day.total)],
    [],
    ["Trabajador", "Asignacion"],
    ...day.assignments.map((a) => [a.workerName, n(a.amount)]),
  ]);
}

function exportGlobal(campaign: Campaign | undefined, download: (name: string, rows: Array<Array<string | number>>) => void) {
  if (!campaign) return;
  const totals = campaignTotals(campaign);
  download(`tonelax-global-${campaign.name.replaceAll(" ", "-")}.csv`, [
    ["Campana", campaign.name],
    ["Producto", campaign.product],
    ["Inicio", shortDate(campaign.startDate)],
    ["Toneladas total", totals.tons],
    ["Asignacion global", totals.gross],
    [],
    ["Trabajador", "Dias asistidos", "Acumulado"],
    ...totals.workers.map((w) => [w.name, w.days, w.total]),
    [],
    ["Fecha", "Toneladas", "Total", "Asistentes"],
    ...campaign.days.map((day) => [shortDate(day.date), n(day.tons), n(day.total), day.assignments.length]),
  ]);
}


(() => {
  const cfg = window.APP_CONFIG || {};
  const $ = id => document.getElementById(id);

  const configured = cfg.supabaseUrl && cfg.supabaseAnonKey &&
    !cfg.supabaseUrl.includes("TU-PROYECTO") &&
    !cfg.supabaseAnonKey.includes("TU_");

  const client = configured && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey)
    : null;

  let user = null;
  let companies = [];
  let qrs = [];
  let scanEvents = [];
  let isSignup = false;
  let currentQrUrl = "";

  // Reconoce estados booleanos y de texto
  const isActive = status =>
    status === true ||
    status === "true" ||
    status === "active";

  const toast = msg => {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2600);
  };

  const escapeHtml = s =>
    String(s ?? "").replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const slug = () =>
    "qr-" + Array.from(crypto.getRandomValues(new Uint8Array(8)))
      .map(x => x.toString(16).padStart(2, "0"))
      .join("");

  const showAuth = () => {
    $("authView").classList.remove("hidden");
    $("appView").classList.add("hidden");
  };

  const showApp = () => {
    $("authView").classList.add("hidden");
    $("appView").classList.remove("hidden");
  };

  async function init() {
    if (!configured) {
      $("authMessage").textContent =
        "Configura config.js con las credenciales de Supabase para comenzar.";
      $("authSubmit").disabled = true;
      return;
    }

    const { data: { session } } = await client.auth.getSession();

    if (session) {
      user = session.user;
      await enterApp();
    } else {
      showAuth();
    }

    client.auth.onAuthStateChange((_event, session) => {
      user = session?.user || null;
      if (user) enterApp();
      else showAuth();
    });
  }

  $("toggleAuth").addEventListener("click", () => {
    isSignup = !isSignup;
    $("authTitle").textContent = isSignup
      ? "Crear administrador"
      : "Bienvenido";
    $("authSubmit").textContent = isSignup
      ? "Crear cuenta"
      : "Iniciar sesión";
    $("toggleAuth").textContent = isSignup
      ? "Ya tengo cuenta · Iniciar sesión"
      : "¿No tienes cuenta? Crear administrador";
    $("password").autocomplete = isSignup
      ? "new-password"
      : "current-password";
    $("authMessage").textContent = "";
  });

  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!client) return;

    const email = $("email").value.trim();
    const password = $("password").value;
    const b = $("authSubmit");

    b.disabled = true;
    b.textContent = "Procesando…";
    $("authMessage").textContent = "";

    try {
      const result = isSignup
        ? await client.auth.signUp({ email, password })
        : await client.auth.signInWithPassword({ email, password });

      if (result.error) throw result.error;

      if (isSignup && !result.data.session) {
        $("authMessage").style.color = "#75dfb0";
        $("authMessage").textContent =
          "Cuenta creada. Confirma tu correo y después inicia sesión.";
      } else if (result.data.session) {
        user = result.data.user;
        await enterApp();
      }
    } catch (err) {
      $("authMessage").style.color = "#ff9d9d";
      $("authMessage").textContent = err.message;
    } finally {
      b.disabled = false;
      b.textContent = isSignup ? "Crear cuenta" : "Iniciar sesión";
    }
  });

  $("logoutBtn").addEventListener("click", () => client.auth.signOut());

  async function enterApp() {
    showApp();
    $("userEmail").textContent = user.email || "Administrador";
    await loadData();
  }

  async function loadData() {
    const [c, q, s, h] = await Promise.all([
      client.from("companies")
        .select("*")
        .order("created_at", { ascending: false }),

      client.from("qr_codes")
        .select("*, companies(business_name)")
        .order("created_at", { ascending: false }),

      client.from("scan_events")
        .select("id", { count: "exact", head: true }),

      client.from("scan_events")
        .select("id, qr_code_id, scanned_at")
        .order("scanned_at", { ascending: false })
        .limit(50)
    ]);

    if (c.error || q.error) {
      toast((c.error || q.error).message);
      return;
    }

    companies = c.data || [];
    qrs = q.data || [];

    $("statCompanies").textContent = companies.length;
    $("statQrs").textContent = qrs.length;

    // Cuenta correctamente los QR activos
    $("statActive").textContent =
      qrs.filter(x => isActive(x.status)).length;

    $("statScans").textContent = s.count ?? 0;

    if (h.error) {
      scanEvents = [];
      $("scanHistoryList").innerHTML =
        '<div class="panel empty-state">No se pudo consultar el historial: ' +
        escapeHtml(h.error.message) + '</div>';
    } else {
      scanEvents = h.data || [];
      renderHistory();
    }

    renderCompanies();
    renderQrs();
    renderRecent();
    fillCompanySelect();
  }

  function renderCompanies() {
    const el = $("companiesList");

    if (!companies.length) {
      el.innerHTML =
        '<div class="panel empty-state">Todavía no has registrado empresas. Selecciona “Nueva empresa” para comenzar.</div>';
      return;
    }

    el.innerHTML = companies.map(c => `
      <article class="company-card">
        <div class="company-symbol">▦</div>
        <div class="card-main">
          <b>${escapeHtml(c.business_name)}</b>
          <small>${escapeHtml(c.contact_email || "Sin correo")} · ${escapeHtml(c.phone || "Sin teléfono")}</small>
        </div>
        <div class="card-actions">
          <button class="mini-btn" data-company-edit="${c.id}">Editar</button>
          <button class="mini-btn danger" data-company-delete="${c.id}">Eliminar</button>
        </div>
      </article>
    `).join("");
  }

  function renderQrs() {
    const term = $("qrSearch").value.toLowerCase();
    const filter = $("qrFilter").value;

    const list = qrs.filter(q =>
      (q.name + " " + (q.companies?.business_name || ""))
        .toLowerCase().includes(term) &&
      (
        filter === "all" ||
        (filter === "active" && isActive(q.status)) ||
        (filter === "inactive" && !isActive(q.status))
      )
    );

    $("qrList").innerHTML = list.length
      ? list.map(q => {
          const active = isActive(q.status);

          return `
            <article class="qr-card">
              <div class="qr-symbol">▣</div>
              <div class="card-main">
                <b>${escapeHtml(q.name)}</b>
                <small>${escapeHtml(q.companies?.business_name || "Empresa")} · ${escapeHtml(q.destination_url)}</small>
              </div>
              <span class="badge ${active ? "" : "off"}">
                ${active ? "Activo" : "Inactivo"}
              </span>
              <div class="card-actions">
                <button class="mini-btn" data-qr-preview="${q.id}">Ver / descargar</button>
                <button class="mini-btn" data-qr-edit="${q.id}">Editar</button>
                <button class="mini-btn" data-qr-toggle="${q.id}">
                  ${active ? "Desactivar" : "Activar"}
                </button>
                <button class="mini-btn danger" data-qr-delete="${q.id}">Eliminar</button>
              </div>
            </article>
          `;
        }).join("")
      : '<div class="panel empty-state">No hay códigos que coincidan con la búsqueda.</div>';
  }

  function renderRecent() {
    const list = qrs.slice(0, 4);

    $("recentList").innerHTML = list.length
      ? list.map(q => {
          const active = isActive(q.status);

          return `
            <div class="company-card">
              <div class="qr-symbol">▣</div>
              <div class="card-main">
                <b>${escapeHtml(q.name)}</b>
                <small>${escapeHtml(q.companies?.business_name || "Empresa")}</small>
              </div>
              <span class="badge ${active ? "" : "off"}">
                ${active ? "Activo" : "Inactivo"}
              </span>
            </div>
          `;
        }).join("")
      : "Aún no hay códigos QR. Crea el primero para comenzar.";
  }

  function renderHistory() {
    const el = $("scanHistoryList");

    if (!scanEvents.length) {
      el.innerHTML =
        '<div class="panel empty-state">Todavía no hay escaneos registrados.</div>';
      return;
    }

    el.innerHTML = scanEvents.map(event => {
      const qr = qrs.find(q => q.id === event.qr_code_id);
      const date = event.scanned_at
        ? new Date(event.scanned_at)
        : null;

      const dateText = date && !isNaN(date.getTime())
        ? date.toLocaleString("es-MX", {
            dateStyle: "medium",
            timeStyle: "short"
          })
        : "Fecha no disponible";

      return `
        <article class="company-card">
          <div class="qr-symbol">▣</div>
          <div class="card-main">
            <b>${escapeHtml(qr?.name || "Código QR")}</b>
            <small>${escapeHtml(qr?.companies?.business_name || "Empresa no disponible")}</small>
          </div>
          <span class="badge">${escapeHtml(dateText)}</span>
        </article>
      `;
    }).join("");
  }

  function fillCompanySelect() {
    $("qrCompany").innerHTML = companies.map(c =>
      `<option value="${c.id}">${escapeHtml(c.business_name)}</option>`
    ).join("");
  }

  function switchTab(tab) {
    document.querySelectorAll(".tab-content")
      .forEach(x => x.classList.add("hidden"));

    $(tab + "Tab").classList.remove("hidden");

    document.querySelectorAll(".nav-item").forEach(x =>
      x.classList.toggle("active", x.dataset.tab === tab)
    );

    $("pageTitle").textContent = ({
      overview: "Resumen general",
      companies: "Empresas",
      codes: "Códigos QR",
      history: "Historial de escaneos"
    })[tab];
  }

  document.querySelectorAll(".nav-item").forEach(b =>
    b.addEventListener("click", () => switchTab(b.dataset.tab))
  );

  document.querySelectorAll("[data-goto]").forEach(b =>
    b.addEventListener("click", () => switchTab(b.dataset.goto))
  );

  $("addCompanyBtn").addEventListener("click", () => openCompany());
  $("quickCreate").addEventListener("click", () => openQr());
  $("addQrBtn").addEventListener("click", () => openQr());

  function openCompany(c = null) {
    $("companyForm").reset();
    $("companyId").value = c?.id || "";
    $("companyName").value = c?.business_name || "";
    $("companyEmail").value = c?.contact_email || "";
    $("companyPhone").value = c?.phone || "";
    $("companyDialogTitle").textContent =
      c ? "Editar empresa" : "Nueva empresa";
    $("companyMessage").textContent = "";
    $("companyDialog").showModal();
  }

  $("companyForm").addEventListener("submit", async e => {
    e.preventDefault();

    const id = $("companyId").value;
    const payload = {
      business_name: $("companyName").value.trim(),
      contact_email: $("companyEmail").value.trim() || null,
      phone: $("companyPhone").value.trim() || null
    };

    const res = id
      ? await client.from("companies").update(payload).eq("id", id)
      : await client.from("companies").insert({
          ...payload,
          owner_id: user.id
        });

    if (res.error) {
      $("companyMessage").textContent = res.error.message;
      return;
    }

    $("companyDialog").close();
    toast("Empresa guardada");
    await loadData();
  });

  $("companiesList").addEventListener("click", async e => {
    const edit = e.target.closest("[data-company-edit]");
    const del = e.target.closest("[data-company-delete]");

    if (edit) {
      openCompany(companies.find(c => c.id === edit.dataset.companyEdit));
    }

    if (del) {
      const c = companies.find(x => x.id === del.dataset.companyDelete);

      if (confirm(`¿Eliminar ${c.business_name} y sus códigos asociados?`)) {
        const r = await client.from("companies")
          .delete()
          .eq("id", c.id);

        if (r.error) {
          toast(r.error.message);
        } else {
          toast("Empresa eliminada");
          await loadData();
        }
      }
    }
  });

  function openQr(q = null) {
    if (!companies.length) {
      toast("Primero registra una empresa");
      switchTab("companies");
      return;
    }

    fillCompanySelect();
    $("qrForm").reset();
    $("qrId").value = q?.id || "";
    $("qrCompany").value = q?.company_id || companies[0].id;
    $("qrName").value = q?.name || "";
    $("qrDestination").value = q?.destination_url || "";
    $("qrDialogTitle").textContent =
      q ? "Editar código QR" : "Nuevo código QR";
    $("qrMessage").textContent = "";
    $("qrDialog").showModal();
  }

  $("qrForm").addEventListener("submit", async e => {
    e.preventDefault();

    const id = $("qrId").value;
    const dest = $("qrDestination").value.trim();
    let parsed;

    try {
      parsed = new URL(dest);
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error();
      }
    } catch {
      $("qrMessage").textContent =
        "Introduce una dirección web válida (http o https).";
      return;
    }

    const payload = {
      company_id: $("qrCompany").value,
      name: $("qrName").value.trim(),
      destination_url: dest,
      updated_at: new Date().toISOString()
    };

    const res = id
      ? await client.from("qr_codes").update(payload).eq("id", id)
      : await client.from("qr_codes").insert({
          ...payload,
          slug: slug(),
          created_by: user.id
        });

    if (res.error) {
      $("qrMessage").textContent = res.error.message;
      return;
    }

    $("qrDialog").close();
    toast("Código QR guardado");
    await loadData();
  });

  function permanentUrl(q) {
    if (!cfg.redirectFunctionUrl ||
        cfg.redirectFunctionUrl.includes("TU-PROYECTO")) {
      return "";
    }

    return cfg.redirectFunctionUrl +
      "?slug=" + encodeURIComponent(q.slug);
  }

  async function preview(q) {
    const link = permanentUrl(q);

    if (!link) {
      toast("Configura redirectFunctionUrl en config.js y despliega la función redirect.");
      return;
    }

    currentQrUrl = link;
    $("previewTitle").textContent = q.name;
    $("qrPermanentUrl").textContent = link;
    $("qrCanvas").innerHTML = "";

    new QRCode($("qrCanvas"), {
      text: link,
      width: 220,
      height: 220,
      colorDark: "#09111f",
      colorLight: "#ffffff",
      correctLevel: QRCode.CorrectLevel.H
    });

    $("previewDialog").showModal();
  }

  $("qrList").addEventListener("click", async e => {
    const p = e.target.closest("[data-qr-preview]");
    const ed = e.target.closest("[data-qr-edit]");
    const tg = e.target.closest("[data-qr-toggle]");
    const dl = e.target.closest("[data-qr-delete]");

    if (p) {
      preview(qrs.find(q => q.id === p.dataset.qrPreview));
    }

    if (ed) {
      openQr(qrs.find(q => q.id === ed.dataset.qrEdit));
    }

    if (tg) {
      const q = qrs.find(x => x.id === tg.dataset.qrToggle);

      const r = await client.from("qr_codes")
        .update({
          status: !isActive(q.status),
          updated_at: new Date().toISOString()
        })
        .eq("id", q.id);

      if (r.error) {
        toast(r.error.message);
      } else {
        toast("Estado actualizado");
        await loadData();
      }
    }

    if (dl) {
      const q = qrs.find(x => x.id === dl.dataset.qrDelete);

      if (confirm(`¿Eliminar el código “${q.name}”?`)) {
        const r = await client.from("qr_codes")
          .delete()
          .eq("id", q.id);

        if (r.error) {
          toast(r.error.message);
        } else {
          toast("Código eliminado");
          await loadData();
        }
      }
    }
  });

  $("qrSearch").addEventListener("input", renderQrs);
  $("qrFilter").addEventListener("change", renderQrs);

  $("copyQrUrl").addEventListener("click", async () => {
    await navigator.clipboard.writeText(currentQrUrl);
    toast("Enlace copiado");
  });

  $("downloadQr").addEventListener("click", () => {
    const img = $("qrCanvas").querySelector("img");

    if (!img) {
      toast("No se pudo generar la imagen");
      return;
    }

    const a = document.createElement("a");
    a.href = img.src;
    a.download = "qr-empresarial.png";
    a.click();
  });

  document.querySelectorAll("[data-close]").forEach(b =>
    b.addEventListener("click", () => $(b.dataset.close).close())
  );

  init();
})();




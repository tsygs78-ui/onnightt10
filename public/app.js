
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

let me = null;
let selectedGroup = 0;
let selectedChoice = "";
let adminData = null;

const money = n => Number(n || 0).toLocaleString("vi-VN") + " VNĐ";
const points = n => Number(n || 0).toLocaleString("vi-VN") + " điểm";

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.style.display = "block";
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(() => {
    el.style.display = "none";
  }, 3200);
}

async function api(url, method = "GET", data) {
  const response = await fetch(url, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || "Có lỗi xảy ra.");
  }

  return result;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

/* =========================
   ĐIỀU HƯỚNG 5 TRANG
========================= */

function showPage(pageId) {
  const allowed = [
    "home",
    "vote",
    "cities",
    "cinema",
    "account",
    "admin"
  ];

  if (!allowed.includes(pageId)) {
    pageId = "home";
  }

  if (pageId === "admin" && (!me || me.role !== "admin")) {
    pageId = "account";
  }

  document.querySelectorAll("main > section.page").forEach(section => {
    section.hidden = section.id !== pageId;
    section.classList.toggle("active", section.id === pageId);
  });

  document.querySelectorAll("#bottomNav .nav-item").forEach(link => {
    const active = link.getAttribute("href") === "#" + pageId;

    link.classList.toggle("active", active);

    if (active) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  });

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function navigate(pageId) {
  showPage(pageId);
  history.replaceState(null, "", "#" + pageId);
}

document.addEventListener("click", event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;

  const pageId = link.getAttribute("href").slice(1);

  if ([
    "home",
    "vote",
    "cities",
    "cinema",
    "account",
    "admin"
  ].includes(pageId)) {
    event.preventDefault();
    navigate(pageId);
  }
});

window.addEventListener("hashchange", () => {
  showPage(location.hash.slice(1) || "home");
});

/* =========================
   TÀI KHOẢN
========================= */

function renderMe() {
  $("#authArea").hidden = !!me;
  $("#memberArea").hidden = !me;
  $("#admin").hidden = !(me && me.role === "admin");

  let adminButton = $("#adminOpenBtn");

  if (me && me.role === "admin") {
    if (!adminButton) {
      adminButton = document.createElement("button");
      adminButton.id = "adminOpenBtn";
      adminButton.className = "btn ghost";
      adminButton.textContent = "Quản trị Admin";
      adminButton.onclick = () => navigate("admin");

      const head = $("#memberArea .member-head");
      if (head) head.appendChild(adminButton);
    }

    adminButton.hidden = false;
  } else if (adminButton) {
    adminButton.hidden = true;
  }

  if (!me) return;

  $("#memberName").textContent = "Xin chào, " + me.username;
  $("#moneyBalance").textContent = money(me.money_balance);
  $("#pointsBalance").textContent = points(me.points_balance);
  $("#availablePoints").textContent = points(me.points_balance);

  $("#bankForm").querySelectorAll("input, button").forEach(input => {
    input.disabled = !!me.has_bank;
  });

  if (me.has_bank) {
    $("#bankForm").querySelector("h3").textContent =
      "Ngân hàng đã liên kết";
  }
}

async function refreshMe() {
  const result = await api("/api/me");

  me = result.user;

  renderMe();

  if (me) {
    await loadHistory();

    if (me.role === "admin") {
      await loadAdmin();
    }
  }
}

async function loadHistory() {
  const result = await api("/api/history");
  const rows = [];

  for (const item of result.ledger) {
    rows.push(`
      <tr>
        <td>${esc(item.created_at)}</td>
        <td>${esc(item.wallet)}</td>
        <td>${esc(item.kind)}</td>
        <td>${Number(item.amount).toLocaleString("vi-VN")}</td>
        <td>${Number(item.balance_after).toLocaleString("vi-VN")}</td>
        <td>${esc(item.note || "")}</td>
      </tr>
    `);
  }

  for (const item of result.votes) {
    rows.push(`
      <tr>
        <td>${esc(item.created_at)}</td>
        <td>Vote</td>
        <td>Nhóm ${esc(item.vote_group)} · ${esc(item.choice)}</td>
        <td>-${Number(item.points_spent).toLocaleString("vi-VN")}</td>
        <td>—</td>
        <td>Vote</td>
      </tr>
    `);
  }

  $("#historyArea").innerHTML = rows.length
    ? `
      <table>
        <thead>
          <tr>
            <th>Thời gian</th>
            <th>Ví</th>
            <th>Loại</th>
            <th>Biến động</th>
            <th>Số dư sau</th>
            <th>Ghi chú</th>
          </tr>
        </thead>
        <tbody>${rows.join("")}</tbody>
      </table>
    `
    : "Chưa có giao dịch.";
}

/* =========================
   NỘI DUNG WEBSITE
========================= */

function postHtml(post) {
  let media = "";

  if (post.media_url) {
    media = post.media_type === "video"
      ? `<video controls src="${esc(post.media_url)}"></video>`
      : `<img src="${esc(post.media_url)}" alt="">`;
  }

  return `
    <article class="post-card">
      ${media}
      <h3>${esc(post.title)}</h3>
      <p>${esc(post.body || "")}</p>
      ${
        post.contact_url
          ? `<a target="_blank" rel="noopener"
              href="${esc(post.contact_url)}">Liên hệ ngay ↗</a>`
          : ""
      }
    </article>
  `;
}

async function loadContent() {
  const result = await api("/api/content");

  $("#cityPosts").innerHTML =
    result.posts
      .filter(post => post.section === "city")
      .map(postHtml)
      .join("") ||
    "<p class='muted'>Chưa có bài viết tỉnh thành.</p>";

  $("#cinemaPosts").innerHTML =
    result.posts
      .filter(post => post.section === "cinema")
      .map(postHtml)
      .join("") ||
    "<p class='muted'>Chưa có nội dung phim.</p>";

  const intro = result.posts
    .filter(post => post.section === "home")
    .map(postHtml)
    .join("");

  if (intro && $(".video")) {
    $(".video").innerHTML = intro;
  }

  const notices = result.notices.map(notice => `
    <div class="post-card">
      <b>${esc(notice.title)}</b>
      <p>${esc(notice.body)}</p>
    </div>
  `).join("");

  let noticeBox = $("#noticeList");

  if (!noticeBox) {
    noticeBox = document.createElement("div");
    noticeBox.id = "noticeList";
    noticeBox.className = "grid two";
    $("#home").appendChild(noticeBox);
  }

  noticeBox.innerHTML = notices;
}

/* =========================
   ĐĂNG NHẬP / ĐĂNG KÝ
========================= */

$("#loginForm").onsubmit = async event => {
  event.preventDefault();

  try {
    await api("/api/login", "POST", formData(event.target));
    event.target.reset();

    await refreshMe();

    toast("Đăng nhập thành công.");
  } catch (error) {
    toast(error.message);
  }
};

$("#registerForm").onsubmit = async event => {
  event.preventDefault();

  try {
    await api("/api/register", "POST", formData(event.target));
    event.target.reset();

    await refreshMe();

    toast("Đăng ký thành công.");
  } catch (error) {
    toast(error.message);
  }
};

$("#logoutBtn").onclick = async () => {
  try {
    await api("/api/logout", "POST", {});

    me = null;
    renderMe();
    navigate("account");

    toast("Đã đăng xuất.");
  } catch (error) {
    toast(error.message);
  }
};

/* =========================
   VOTE
========================= */

$$(".vote-open").forEach(button => {
  button.onclick = () => {
    selectedGroup = Number(button.dataset.group);
    selectedChoice = "";

    $("#selectedGroup").textContent = "Nhóm " + selectedGroup;
    $("#selectedChoice").textContent = "Chưa chọn";

    $$(".choices button").forEach(item => {
      item.classList.remove("selected");
    });

    navigate("vote");
  };
});

$$(".choices button").forEach(button => {
  button.onclick = () => {
    const card = button.closest(".vote-card");

    card.querySelectorAll("button[data-choice]").forEach(item => {
      item.classList.remove("selected");
    });

    button.classList.add("selected");

    selectedChoice = button.dataset.choice;

    const group = card.querySelector(".vote-open").dataset.group;

    selectedGroup = Number(group);

    $("#selectedGroup").textContent = "Nhóm " + group;
    $("#selectedChoice").textContent = selectedChoice;
  };
});

$("#voteAmount").oninput = () => {
  $("#totalPoints").textContent =
    points(Number($("#voteAmount").value || 0));

  $("#addedPoints").textContent = "0 lượt";
};

$("#confirmVote").onclick = async () => {
  try {
    if (!me) {
      throw new Error("Vui lòng đăng nhập.");
    }

    if (!selectedGroup || !selectedChoice) {
      throw new Error("Hãy chọn nhóm Vote và một lựa chọn.");
    }

    const amount = Number($("#voteAmount").value);

    if (!Number.isSafeInteger(amount) || amount < 1000) {
      throw new Error("Nhập số tiền từ 1.000 VNĐ trở lên.");
    }

    const result = await api("/api/vote", "POST", {
      group: selectedGroup,
      choice: selectedChoice,
      amountVnd: amount
    });

    me = result.user;

    renderMe();
    await loadHistory();

    $("#addedPoints").textContent = "1 lượt";

    toast("Đã ghi nhận Vote và trừ " + points(amount) + ".");
  } catch (error) {
    toast(error.message);
  }
};

/* =========================
   NGÂN HÀNG
========================= */

$("#bankForm").onsubmit = async event => {
  event.preventDefault();

  try {
    await api("/api/bank", "POST", formData(event.target));

    await refreshMe();

    toast("Đã liên kết ngân hàng.");
  } catch (error) {
    toast(error.message);
  }
};

/* =========================
   NẠP VÀ RÚT TIỀN
========================= */

$("#depositBtn").onclick = async () => {
  try {
    await api("/api/request", "POST", {
      kind: "deposit",
      amount: Number($("#depositAmount").value),
      note: $("#depositNote").value
    });

    await loadHistory();

    toast("Đã gửi yêu cầu nạp. Điểm được cộng sau khi Admin duyệt.");
  } catch (error) {
    toast(error.message);
  }
};

$("#withdrawBtn").onclick = async () => {
  try {
    await api("/api/request", "POST", {
      kind: "withdraw",
      amount: Number($("#withdrawAmount").value)
    });

    await loadHistory();

    toast("Đã gửi yêu cầu rút.");
  } catch (error) {
    toast(error.message);
  }
};

/* =========================
   BÁO CÁO SỰ CỐ
========================= */

$("#reportForm").onsubmit = async event => {
  event.preventDefault();

  try {
    await api("/api/report", "POST", formData(event.target));

    event.target.reset();

    toast("Đã gửi báo cáo sự cố.");
  } catch (error) {
    toast(error.message);
  }
};

/* =========================
   QUẢN TRỊ ADMIN
========================= */

async function loadAdmin() {
  if (!me || me.role !== "admin") {
    throw new Error("Bạn không có quyền truy cập Admin.");
  }

  adminData = await api("/api/admin/overview");

  const data = adminData;

  $("#adminContent").innerHTML = `
    <div class="admin-block">
      <h3>Mã mời đăng ký</h3>
      <button id="newInvite" class="btn">Tạo mã mời</button>
      <div id="inviteResult"></div>
      <p class="hint">
        ${data.invites.map(item =>
          esc(item.code) + " · " +
          (item.used_by ? "Đã dùng" : "Chưa dùng")
        ).join("<br>")}
      </p>
    </div>

    <div class="admin-block">
      <h3>Thành viên (${data.users.length})</h3>

      ${data.users.map(user => `
        <div class="admin-row">
          <b>${esc(user.username)}</b> · ${esc(user.role)}
          · Ví tiền ${money(user.money_balance)}
          · Ví điểm ${points(user.points_balance)}

          <br>
          <small>
            ${user.locked ? "Đã khóa" : "Đang hoạt động"}
            ·
            ${user.frozen ? "Đóng băng" : "Không đóng băng"}
          </small>

          <br>

          <button class="smallbtn"
            data-user="${user.id}"
            data-lock="${user.locked ? 0 : 1}">
            ${user.locked ? "Mở khóa" : "Khóa"}
          </button>

          <button class="smallbtn"
            data-user="${user.id}"
            data-freeze="${user.frozen ? 0 : 1}">
            ${user.frozen ? "Bỏ đóng băng" : "Đóng băng"}
          </button>

          <button class="smallbtn" data-adjust="${user.id}">
            Cộng/trừ ví
          </button>

          <button class="smallbtn" data-bank="${user.id}">
            Xem/sửa ngân hàng
          </button>
        </div>
      `).join("")}
    </div>

    <div class="admin-block">
      <h3>Yêu cầu nạp / rút</h3>

      ${data.requests.map(request => `
        <div class="admin-row">
          #${request.id} · ${esc(request.username)}
          · ${esc(request.kind)}
          · ${money(request.amount)}
          · <b>${esc(request.status)}</b>

          <br>
          <small>
            ${esc(request.created_at)}
            · ${esc(request.note || "")}
          </small>

          <br>

          ${
            request.status === "pending"
              ? (
                  request.kind === "deposit"
                    ? `<button class="smallbtn"
                        data-request="${request.id}"
                        data-action="approve">Duyệt nạp điểm</button>`
                    : `<button class="smallbtn"
                        data-request="${request.id}"
                        data-action="paid">Xác nhận đã chuyển tiền</button>`
                ) +
                `<button class="smallbtn"
                  data-request="${request.id}"
                  data-action="reject">Từ chối</button>`
              : ""
          }
        </div>
      `).join("") || "Chưa có yêu cầu."}
    </div>

    <div class="admin-block">
      <h3>Báo cáo lỗi / sự cố</h3>

      ${data.reports.map(report => `
        <div class="admin-row">
          #${report.id} · ${esc(report.username || "Ẩn danh")}
          · <b>${esc(report.subject)}</b>

          <p>${esc(report.message)}</p>
          <small>${esc(report.status)}</small>

          <br>

          <button class="smallbtn" data-report="${report.id}">
            Đánh dấu đã xem
          </button>
        </div>
      `).join("") || "Chưa có báo cáo."}
    </div>

    <div class="admin-block">
      <h3>Đăng bài tỉnh thành / rạp chiếu</h3>

      <form id="postForm">
        <label>Chuyên mục
          <select name="section">
            <option value="home">Trang chủ / Video giới thiệu</option>
            <option value="city">Tỉnh thành</option>
            <option value="cinema">Rạp chiếu phim</option>
          </select>
        </label>

        <label>Tiêu đề
          <input name="title" required>
        </label>

        <label>Nội dung
          <textarea name="body"></textarea>
        </label>

        <label>URL ảnh/video
          <input name="mediaUrl" placeholder="https://...">
        </label>

        <label>Loại media
          <select name="mediaType">
            <option value="image">Ảnh</option>
            <option value="video">Video</option>
          </select>
        </label>

        <label>Link liên hệ
          <input name="contactUrl">
        </label>

        <button class="btn">Đăng bài</button>
      </form>

      <h4>Bài đã đăng</h4>

      ${data.posts.map(post => `
        <div class="admin-row">
          [${esc(post.section)}] ${esc(post.title)}
          <button class="smallbtn" data-delpost="${post.id}">
            Xóa
          </button>
        </div>
      `).join("")}
    </div>

    <div class="admin-block">
      <h3>Thông báo</h3>

      <form id="noticeForm">
        <label>Tiêu đề
          <input name="title" required>
        </label>

        <label>Nội dung
          <textarea name="body" required></textarea>
        </label>

        <button class="btn">Đăng thông báo</button>
      </form>

      ${data.notices.map(notice => `
        <div class="admin-row">
          ${esc(notice.title)}
          <button class="smallbtn" data-delnotice="${notice.id}">
            Xóa
          </button>
        </div>
      `).join("")}
    </div>
  `;

  $("#newInvite").onclick = async () => {
    try {
      const result = await api("/api/admin/invite", "POST", {});

      $("#inviteResult").innerHTML =
        `<b>Mã mời: ${esc(result.code)}</b>`;

      toast("Đã tạo mã mời.");
    } catch (error) {
      toast(error.message);
    }
  };

  $$("[data-user][data-lock]").forEach(button => {
    button.onclick = async () => {
      try {
        const user = adminData.users.find(
          item => item.id === Number(button.dataset.user)
        );

        await api(
          `/api/admin/user/${button.dataset.user}/status`,
          "POST",
          {
            locked: button.dataset.lock === "1",
            frozen: !!user.frozen
          }
        );

        await loadAdmin();
        toast("Đã cập nhật trạng thái.");
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $$("[data-user][data-freeze]").forEach(button => {
    button.onclick = async () => {
      try {
        const user = adminData.users.find(
          item => item.id === Number(button.dataset.user)
        );

        await api(
          `/api/admin/user/${button.dataset.user}/status`,
          "POST",
          {
            locked: !!user.locked,
            frozen: button.dataset.freeze === "1"
          }
        );

        await loadAdmin();
        toast("Đã cập nhật trạng thái.");
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $$("[data-adjust]").forEach(button => {
    button.onclick = async () => {
      const wallet = prompt("Nhập money hoặc points");
      if (!wallet) return;

      const delta = Number(
        prompt("Nhập số dương để cộng, số âm để trừ")
      );

      if (!Number.isSafeInteger(delta) || !delta) return;

      const note = prompt("Lý do điều chỉnh") || "Admin điều chỉnh";

      try {
        await api(
          `/api/admin/user/${button.dataset.adjust}/balance`,
          "POST",
          { wallet, delta, note }
        );

        await loadAdmin();
        toast("Đã điều chỉnh số dư.");
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $$("[data-bank]").forEach(button => {
    button.onclick = async () => {
      try {
        const result = await api(
          `/api/admin/user/${button.dataset.bank}/bank`
        );

        const [bankName, accountName, accountNumber] =
          (result.bank || "").split(" | ");

        const bank = prompt("Ngân hàng", bankName || "");
        if (bank === null) return;

        const name = prompt("Chủ tài khoản", accountName || "");
        if (name === null) return;

        const number = prompt("Số tài khoản", accountNumber || "");
        if (number === null) return;

        await api(
          `/api/admin/user/${button.dataset.bank}/bank`,
          "POST",
          {
            bankName: bank,
            accountName: name,
            accountNumber: number
          }
        );

        toast("Đã cập nhật ngân hàng.");
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $$("[data-request]").forEach(button => {
    button.onclick = async () => {
      const note = prompt("Ghi chú Admin (không bắt buộc)") || "";

      try {
        await api(
          `/api/admin/request/${button.dataset.request}`,
          "POST",
          {
            action: button.dataset.action,
            adminNote: note
          }
        );

        await loadAdmin();
        await refreshMe();

        toast("Đã xử lý yêu cầu.");
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $$("[data-report]").forEach(button => {
    button.onclick = async () => {
      try {
        await api(
          `/api/admin/report/${button.dataset.report}`,
          "POST",
          { status: "reviewed" }
        );

        await loadAdmin();
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $("#postForm").onsubmit = async event => {
    event.preventDefault();

    try {
      await api("/api/admin/post", "POST", formData(event.target));

      await loadAdmin();
      await loadContent();

      toast("Đã đăng bài.");
    } catch (error) {
      toast(error.message);
    }
  };

  $("#noticeForm").onsubmit = async event => {
    event.preventDefault();

    try {
      await api("/api/admin/notice", "POST", formData(event.target));

      await loadAdmin();

      toast("Đã đăng thông báo.");
    } catch (error) {
      toast(error.message);
    }
  };

  $$("[data-delpost]").forEach(button => {
    button.onclick = async () => {
      if (!confirm("Xóa bài này?")) return;

      try {
        await api(
          `/api/admin/post/${button.dataset.delpost}/delete`,
          "POST",
          {}
        );

        await loadAdmin();
        await loadContent();
      } catch (error) {
        toast(error.message);
      }
    };
  });

  $$("[data-delnotice]").forEach(button => {
    button.onclick = async () => {
      if (!confirm("Xóa thông báo này?")) return;

      try {
        await api(
          `/api/admin/notice/${button.dataset.delnotice}/delete`,
          "POST",
          {}
        );

        await loadAdmin();
      } catch (error) {
        toast(error.message);
      }
    };
  });
}

$("#refreshAdmin").onclick = async () => {
  try {
    await loadAdmin();
    toast("Đã tải lại dữ liệu Admin.");
  } catch (error) {
    toast(error.message);
  }
};

/* =========================
   KHỞI ĐỘNG WEBSITE
========================= */

(async () => {
  showPage(location.hash.slice(1) || "home");

  try {
    await loadContent();
    await refreshMe();
    showPage(location.hash.slice(1) || "home");
  } catch (error) {
    toast(error.message);
  }
})();


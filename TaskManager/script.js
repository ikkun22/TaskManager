"use strict";

// LocalStorageの保存キー、初期カテゴリー、優先度順を定義する
const STORAGE_KEY = "taskManager.tasks";
const CATEGORY_KEY = "taskManager.categories";
const THEME_KEY = "taskManager.theme";
const DEFAULT_CATEGORIES = ["仕事", "勉強", "プライベート"];
const PRIORITY_SCORE = { 高: 3, 中: 2, 低: 1 };

// アプリ全体で使うデータと、現在選択中の画面条件を保持する
let tasks = loadTasks();
let categories = loadCategories();
let activeStatus = "all";
let activeCategory = null;
let deleteTaskId = null;
let toastTimer = null;

// CSSセレクターに一致する最初のHTML要素を取得する
const $ = (selector) => document.querySelector(selector);

// LocalStorageからタスクを読み込み、未保存または不正なデータなら空配列を返す
function loadTasks() {
    try {
        const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

// 保存済みカテゴリーを読み込み、データがなければ初期カテゴリーを返す
function loadCategories() {
    try {
        const parsed = JSON.parse(localStorage.getItem(CATEGORY_KEY));
        return Array.isArray(parsed) && parsed.length ? parsed : [...DEFAULT_CATEGORIES];
    } catch {
        return [...DEFAULT_CATEGORIES];
    }
}

// タスク配列をJSONに変換してLocalStorageへ保存する
function saveTasks() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

// カテゴリー配列をJSONに変換してLocalStorageへ保存する
function saveCategories() {
    localStorage.setItem(CATEGORY_KEY, JSON.stringify(categories));
}

// HTMLに使えない文字をエスケープし、入力値がHTMLとして解釈されるのを防ぐ
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

// 日付文字列を「月日」形式にし、値がない・不正な場合は「期限なし」と表示する
function formatDate(value) {
    if (!value) return "期限なし";
    const date = new Date(`${value}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "期限なし";
    return `${date.getMonth() + 1}月${date.getDate()}日`;
}

// 今日の日付と比較して期限超過かを判定する。完了済みや期限なしは対象外
function isOverdue(task) {
    if (!task.dueDate || task.status === "完了") return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(`${task.dueDate}T00:00:00`) < today;
}

// 進捗状況に対応するCSSクラス名を返す
function statusClass(status) {
    return status === "完了" ? "status-completed" : status === "作業中" ? "status-in-progress" : "status-not-started";
}

// 優先度に対応するCSSクラス名を返す
function priorityClass(priority) {
    return priority === "高" ? "priority-high" : priority === "低" ? "priority-low" : "priority-medium";
}

// 操作結果のメッセージを表示し、一定時間後に自動で隠す
function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

// 全タスクを進捗状況ごとに数え、画面更新に使う件数を返す
function counts() {
    return {
        total: tasks.length,
        notStarted: tasks.filter((task) => task.status === "未着手").length,
        inProgress: tasks.filter((task) => task.status === "作業中").length,
        completed: tasks.filter((task) => task.status === "完了").length,
        overdue: tasks.filter(isOverdue).length
    };
}

// 集計値、完了率、期限が近いタスク、最近登録したタスクをダッシュボードに反映する
function updateDashboard() {
    const count = counts();
    $("#totalCount").textContent = count.total;
    $("#notStartedCount").textContent = count.notStarted;
    $("#inProgressCount").textContent = count.inProgress;
    $("#completedCount").textContent = count.completed;
    $("#notStartedNavCount").textContent = count.notStarted;
    $("#inProgressNavCount").textContent = count.inProgress;
    $("#overdueNavCount").textContent = count.overdue;
    $("#legendNotStarted").textContent = count.notStarted;
    $("#legendInProgress").textContent = count.inProgress;
    $("#legendCompleted").textContent = count.completed;

    const rate = count.total ? Math.round((count.completed / count.total) * 100) : 0;
    $("#completionRate").textContent = `${rate}%`;
    $("#progressRing").style.setProperty("--progress", `${rate}%`);

    renderUpcomingTasks();
    renderRecentTasks();
}

// 未完了かつ期限が設定されたタスクを期限順に並べ、最大3件描画する
function renderUpcomingTasks() {
    const container = $("#upcomingTasks");
    const upcoming = tasks
        .filter((task) => task.status !== "完了" && task.dueDate)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 3);

    if (!upcoming.length) {
        container.innerHTML = emptyState("期限が設定されたタスクはありません");
        return;
    }

    container.innerHTML = upcoming.map((task) => `
        <div class="dashboard-task">
            <div>
                <button class="dashboard-task-name" data-action="details" data-task-id="${escapeHtml(task.id)}">${escapeHtml(task.name)}</button>
                <div class="dashboard-task-meta">
                    <span>${escapeHtml(task.category || "カテゴリーなし")}</span>
                    <span>・</span>
                    <span class="badge ${priorityClass(task.priority)}">${escapeHtml(task.priority)}</span>
                </div>
            </div>
            <span class="due-text ${isOverdue(task) ? "overdue" : ""}">${isOverdue(task) ? "期限切れ " : ""}${formatDate(task.dueDate)}</span>
        </div>
    `).join("");
}

// タスク一覧の列名を共通HTMLとして返す
function tableHeader() {
    return `
        <div class="task-table-header">
            <span>タスク名</span><span>カテゴリー</span><span>進捗</span><span>期限</span><span></span>
        </div>
    `;
}

// 一覧が空のときに表示するアイコン、見出し、案内文を生成する
function emptyState(message) {
    return `
        <div class="empty-state">
            <svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/></svg>
            <strong>タスクがありません</strong>
            <p>${escapeHtml(message)}</p>
        </div>
    `;
}

// タスク1件分のHTMLを生成する。ボタン操作はdata-action属性で識別する
function taskRow(task) {
    const completed = task.status === "完了";
    return `
        <div class="task-row" data-id="${escapeHtml(task.id)}">
            <div class="task-name-cell">
                <button class="task-checkbox ${completed ? "checked" : ""}" data-action="toggle" aria-label="${completed ? "未完了に戻す" : "完了にする"}">
                    ${completed ? '<svg viewBox="0 0 24 24"><path d="M6 12l4 4 8-8"/></svg>' : ""}
                </button>
                <button class="task-name ${completed ? "completed" : ""}" data-action="details" aria-label="詳細を表示: ${escapeHtml(task.name)}">${escapeHtml(task.name)}</button>
            </div>
            <span class="task-category">${escapeHtml(task.category || "カテゴリーなし")}</span>
            ${completed
                ? `<span class="badge ${statusClass(task.status)}">${escapeHtml(task.status)}</span>`
                : `<button class="badge ${statusClass(task.status)}" data-action="status-toggle" aria-label="進捗を変更（現在: ${escapeHtml(task.status)}）" title="クリックして未着手・作業中を切り替え">${escapeHtml(task.status)}</button>`}
            <span class="${isOverdue(task) ? "due-text overdue" : "due-text"}">${isOverdue(task) ? "期限切れ " : ""}${formatDate(task.dueDate)}</span>
            <div class="row-actions">
                <button class="row-action" data-action="edit" aria-label="編集"><svg viewBox="0 0 24 24"><path d="M14 5l5 5L9 20H4v-5zM12 7l5 5"/></svg></button>
                <button class="row-action delete" data-action="delete" aria-label="削除"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg></button>
            </div>
        </div>
    `;
}

// 登録日時の新しい順に最大5件を並べ、ダッシュボードに描画する
function renderRecentTasks() {
    const container = $("#recentTasks");
    const recent = [...tasks].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5);
    container.innerHTML = recent.length ? tableHeader() + recent.map(taskRow).join("") : emptyState("タスクを追加するとここに表示されます");
}

// 検索語と各フィルターを適用し、選択された基準でタスクを並べ替えて返す
function getFilteredTasks() {
    const search = $("#searchInput").value.trim().toLowerCase();
    const status = $("#statusFilter").value;
    const priority = $("#priorityFilter").value;
    const sort = $("#sortSelect").value;

    const filtered = tasks.filter((task) => {
        const matchesSearch = task.name.toLowerCase().includes(search);
        const matchesStatus = activeStatus === "overdue"
            ? isOverdue(task)
            : activeStatus === "all"
                ? (status === "all" || task.status === status)
                : task.status === activeStatus;
        const matchesPriority = priority === "all" || task.priority === priority;
        const matchesCategory = !activeCategory || task.category === activeCategory;
        return matchesSearch && matchesStatus && matchesPriority && matchesCategory;
    });

    return filtered.sort((a, b) => {
        if (sort === "createdDesc") return new Date(b.createdAt) - new Date(a.createdAt);
        if (sort === "priorityDesc") return (PRIORITY_SCORE[b.priority] || 0) - (PRIORITY_SCORE[a.priority] || 0);
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return a.dueDate.localeCompare(b.dueDate);
    });
}

// 絞り込み結果をタスク一覧画面に描画する
function renderTasksList() {
    const container = $("#tasksList");
    const filtered = getFilteredTasks();
    container.innerHTML = filtered.length ? tableHeader() + filtered.map(taskRow).join("") : emptyState("条件に一致するタスクがありません");
}

// カテゴリー情報をサイドバー、タスクフォーム、管理一覧の各表示に反映する
function renderCategories() {
    const nav = $("#categoryNav");
    nav.innerHTML = categories.map((category) => `
        <button class="nav-item" data-view="tasks" data-category="${escapeHtml(category)}">
            <span class="category-dot"></span><span>${escapeHtml(category)}</span>
        </button>
    `).join("");

    const select = $("#taskCategory");
    select.innerHTML = categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join("");
    if (!categories.length) select.innerHTML = '<option value="">カテゴリーなし</option>';

    const list = $("#categoryList");
    list.innerHTML = categories.map((category) => {
        const count = tasks.filter((task) => task.category === category).length;
        return `
            <button class="category-item ${activeCategory === category ? "active" : ""}" data-category="${escapeHtml(category)}">
                <span class="category-dot"></span>
                <span>${escapeHtml(category)}</span>
                <strong>${count}</strong>
                <span class="category-delete" data-delete-category="${escapeHtml(category)}" title="カテゴリーを削除">
                    <svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></svg>
                </span>
            </button>
        `;
    }).join("");
}

// 選択中カテゴリーのタスクを見つけ、カテゴリー画面に描画する
function renderCategoryTasks() {
    const container = $("#categoryTasks");
    const title = $("#categoryTaskTitle");
    if (!activeCategory) {
        title.textContent = "カテゴリー別タスク";
        container.innerHTML = emptyState("カテゴリーを選択してください");
        return;
    }
    title.textContent = activeCategory;
    const filtered = tasks.filter((task) => task.category === activeCategory);
    container.innerHTML = filtered.length ? tableHeader() + filtered.map(taskRow).join("") : emptyState(`${activeCategory}のタスクはありません`);
}

// タスクやカテゴリーを変更した後、関連するすべての画面を再描画する
function updateAll() {
    updateDashboard();
    renderTasksList();
    renderCategories();
    renderCategoryTasks();
}

// 指定した画面だけを表示し、ナビゲーション状態とモバイルメニューを更新する
function switchView(viewName) {
    document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
    $(`#${viewName}View`).classList.add("active");
    document.querySelectorAll(".nav-item[data-view]").forEach((item) => item.classList.remove("active"));

    const matchingNav = document.querySelector(`.nav-item[data-view="${viewName}"]`);
    if (matchingNav) matchingNav.classList.add("active");

    $("#sidebar").classList.remove("open");
    $("#sidebarOverlay").classList.remove("open");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// 新規作成または編集データでフォームを準備し、入力ダイアログを開く
function openTaskModal(task = null) {
    $("#taskForm").reset();
    $("#taskId").value = task ? task.id : "";
    $("#modalTitle").textContent = task ? "タスクを編集" : "タスクを追加";
    $("#saveTaskButton").textContent = task ? "変更を保存" : "タスクを追加";
    $("#taskName").value = task?.name || "";
    $("#taskDescription").value = task?.description || "";
    $("#taskDueDate").value = task?.dueDate || "";
    $("#taskPriority").value = task?.priority || "中";
    $("#taskStatus").value = task?.status || "未着手";

    renderCategories();
    if (task?.category) $("#taskCategory").value = task.category;

    $("#taskModal").classList.add("open");
    $("#taskModal").setAttribute("aria-hidden", "false");
    setTimeout(() => $("#taskName").focus(), 50);
}

// タスクダイアログを閉じ、アクセシビリティ用の状態も更新する
function closeTaskModal() {
    $("#taskModal").classList.remove("open");
    $("#taskModal").setAttribute("aria-hidden", "true");
}

// 選択したタスクの説明を読み取り専用ダイアログに表示する
function openTaskDetails(task) {
    $("#detailsTitle").textContent = task.name;
    $("#detailsDescription").textContent = task.description || "詳細・説明は登録されていません。";
    $("#detailsCategory").textContent = task.category || "カテゴリーなし";
    $("#detailsDueDate").textContent = formatDate(task.dueDate);
    $("#detailsPriority").textContent = task.priority || "中";
    $("#detailsStatus").textContent = task.status;
    $("#taskDetailsModal").classList.add("open");
    $("#taskDetailsModal").setAttribute("aria-hidden", "false");
}

// タスク詳細ダイアログを閉じる
function closeTaskDetails() {
    $("#taskDetailsModal").classList.remove("open");
    $("#taskDetailsModal").setAttribute("aria-hidden", "true");
}

// 削除対象のタスクIDを記録し、削除確認ダイアログを表示する
function openDeleteModal(taskId) {
    deleteTaskId = taskId;
    $("#deleteModal").classList.add("open");
    $("#deleteModal").setAttribute("aria-hidden", "false");
}

// 削除確認ダイアログを閉じ、保持していた削除対象IDを消去する
function closeDeleteModal() {
    deleteTaskId = null;
    $("#deleteModal").classList.remove("open");
    $("#deleteModal").setAttribute("aria-hidden", "true");
}

// ダッシュボード上部に今日の日付と曜日を表示する
function setTodayLabel() {
    const now = new Date();
    const weekdays = ["日", "月", "火", "水", "木", "金", "土"];
    $("#todayLabel").textContent = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日（${weekdays[now.getDay()]}）`;
}

// 動的に作られるボタンのクリックをまとめて受け取り、対象の操作を判定する
document.addEventListener("click", (event) => {
    // サイドバーのナビゲーションから画面や進捗別一覧へ移動する
    const navItem = event.target.closest(".nav-item[data-view]");
    if (navItem) {
        const view = navItem.dataset.view;
        if (navItem.dataset.status) {
            activeStatus = navItem.dataset.status === "overdue" ? "overdue" : "all";
            activeCategory = null;
            $("#statusFilter").value = activeStatus === "overdue" || navItem.dataset.status === "all" ? "all" : navItem.dataset.status;
            $("#tasksTitle").textContent = activeStatus === "overdue" ? "期限切れ" : navItem.dataset.status === "all" ? "すべてのタスク" : navItem.dataset.status;
        }
        if (navItem.dataset.category) {
            activeCategory = navItem.dataset.category;
            activeStatus = "all";
            $("#tasksTitle").textContent = navItem.dataset.category;
            $("#statusFilter").value = "all";
        }
        switchView(view);
        if (view === "tasks") renderTasksList();
        if (view === "categories") renderCategoryTasks();
    }

    // ダッシュボードの「すべて見る」から全タスク一覧へ移動する
    const viewLink = event.target.closest("[data-view-link]");
    if (viewLink) {
        activeStatus = "all";
        activeCategory = null;
        $("#tasksTitle").textContent = "すべてのタスク";
        $("#statusFilter").value = "all";
        switchView("tasks");
        renderTasksList();
    }

    // カテゴリーを選択するか、未使用カテゴリーを削除する
    const categoryItem = event.target.closest(".category-item");
    if (categoryItem) {
        const deleteControl = event.target.closest("[data-delete-category]");
        if (deleteControl) {
            event.stopPropagation();
            const category = deleteControl.dataset.deleteCategory;
            const count = tasks.filter((task) => task.category === category).length;
            if (count) {
                showToast("このカテゴリーを使うタスクがあるため削除できません");
            } else {
                categories = categories.filter((item) => item !== category);
                if (activeCategory === category) activeCategory = null;
                saveCategories();
                renderCategories();
                renderCategoryTasks();
                showToast("カテゴリーを削除しました");
            }
            return;
        }
        activeCategory = categoryItem.dataset.category;
        renderCategories();
        renderCategoryTasks();
    }

    // タスク行の完了切り替え、編集、削除をdata-actionに応じて実行する
    const actionButton = event.target.closest("[data-action]");
    if (actionButton) {
        const row = actionButton.closest(".task-row");
        const taskId = row?.dataset.id || actionButton.dataset.taskId;
        const task = tasks.find((item) => item.id === taskId);
        if (!task) return;
        const action = actionButton.dataset.action;
        if (action === "details") {
            openTaskDetails(task);
        } else if (action === "status-toggle") {
            task.status = task.status === "未着手" ? "作業中" : "未着手";
            saveTasks();
            updateAll();
            showToast(`進捗を「${task.status}」に変更しました`);
        } else if (action === "toggle") {
            task.status = task.status === "完了" ? "未着手" : "完了";
            saveTasks();
            updateAll();
            showToast(task.status === "完了" ? "タスクを完了しました" : "タスクを未完了に戻しました");
        } else if (action === "edit") {
            openTaskModal(task);
        } else if (action === "delete") {
            openDeleteModal(task.id);
        }
    }
});

// タスクフォームの送信を受け取り、入力値を検証して新規登録または更新する
$("#taskForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const id = $("#taskId").value;
    const name = $("#taskName").value.trim();
    if (!name) {
        $("#taskName").focus();
        showToast("タスク名を入力してください");
        return;
    }

    const values = {
        name,
        description: $("#taskDescription").value.trim(),
        category: $("#taskCategory").value || "",
        dueDate: $("#taskDueDate").value,
        priority: $("#taskPriority").value,
        status: $("#taskStatus").value
    };

    if (id) {
        const task = tasks.find((item) => item.id === id);
        if (task) Object.assign(task, values);
        showToast("タスクを更新しました");
    } else {
        tasks.push({
            id: (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random()}`,
            ...values,
            createdAt: new Date().toISOString()
        });
        showToast("タスクを追加しました");
    }

    saveTasks();
    updateAll();
    closeTaskModal();
});

// カテゴリーフォームの送信を受け取り、空欄・重複を確認して保存する
$("#categoryForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#categoryName");
    const name = input.value.trim();
    if (!name) return;
    if (categories.includes(name)) {
        showToast("同じカテゴリー名が既にあります");
        return;
    }
    categories.push(name);
    saveCategories();
    input.value = "";
    renderCategories();
    showToast("カテゴリーを追加しました");
});

// 検索入力や絞り込み・並べ替え条件の変更ごとにタスク一覧を更新する
["searchInput", "statusFilter", "priorityFilter", "sortSelect"].forEach((id) => {
    $(`#${id}`).addEventListener(id === "searchInput" ? "input" : "change", () => {
        // 進捗フィルターを手動変更した場合は、サイドバー側の期限切れ条件を解除する
        if (id === "statusFilter") {
            activeStatus = "all";
            if (!activeCategory) {
                $("#tasksTitle").textContent = $("#statusFilter").value === "all" ? "すべてのタスク" : $("#statusFilter").value;
            }
        }
        renderTasksList();
    });
});

// 追加ボタンで新規フォームを開き、閉じる・キャンセル操作でダイアログを閉じる
$("#addTaskButton").addEventListener("click", () => openTaskModal());
$("#closeModalButton").addEventListener("click", closeTaskModal);
$("#cancelModalButton").addEventListener("click", closeTaskModal);
$("#cancelDeleteButton").addEventListener("click", closeDeleteModal);
$("#closeTaskDetailsButton").addEventListener("click", closeTaskDetails);
$("#closeTaskDetailsFooterButton").addEventListener("click", closeTaskDetails);

// 確認されたタスクを配列とLocalStorageから削除して、画面を更新する
$("#confirmDeleteButton").addEventListener("click", () => {
    if (!deleteTaskId) return;
    tasks = tasks.filter((task) => task.id !== deleteTaskId);
    saveTasks();
    updateAll();
    closeDeleteModal();
    showToast("タスクを削除しました");
});

// ダイアログの外側をクリックした場合に限り、開いているダイアログを閉じる
["taskModal", "taskDetailsModal", "deleteModal"].forEach((id) => {
    $(`#${id}`).addEventListener("click", (event) => {
        if (event.target !== $(`#${id}`)) return;
        if (id === "taskModal") closeTaskModal();
        else if (id === "taskDetailsModal") closeTaskDetails();
        else closeDeleteModal();
    });
});

// Escapeキーでタスク入力または削除確認のダイアログを閉じる
document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeTaskModal();
    closeTaskDetails();
    closeDeleteModal();
});

// モバイル用メニューボタンでサイドバーと背景オーバーレイを表示する
$("#menuButton").addEventListener("click", () => {
    $("#sidebar").classList.add("open");
    $("#sidebarOverlay").classList.add("open");
});

// 背景オーバーレイをクリックしたらモバイル用サイドバーを閉じる
$("#sidebarOverlay").addEventListener("click", () => {
    $("#sidebar").classList.remove("open");
    $("#sidebarOverlay").classList.remove("open");
});

// 指定テーマのCSSクラスを切り替え、選択をLocalStorageに保存する
function applyTheme(theme) {
    document.body.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_KEY, theme);
}

// テーマ切り替えボタンでライト・ダークを交互に選択する
$("#themeButton").addEventListener("click", () => {
    const nextTheme = document.body.classList.contains("dark") ? "light" : "dark";
    applyTheme(nextTheme);
});

// 起動時に日付、保存済みテーマ、LocalStorageのデータを画面へ反映する
setTodayLabel();
applyTheme(localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light");
updateAll();

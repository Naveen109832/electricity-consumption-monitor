/**
 * Electricity Consumption Monitor - Authentication
 * Sign in, account creation (with inline validation), session restore and sign out.
 */

const Auth = {
  currentUser: null,
  currentHousehold: null,

  init() {
    const tabLogin = document.getElementById("tab-login");
    const tabRegister = document.getElementById("tab-register");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");

    tabLogin.addEventListener("click", () => this.setMode("login"));
    tabRegister.addEventListener("click", () => this.setMode("register"));
    loginForm.addEventListener("submit", (e) => this.handleLogin(e));
    registerForm.addEventListener("submit", (e) => this.handleRegister(e));

    window.addEventListener("auth:expired", () => {
      this.currentUser = null;
      this.currentHousehold = null;
      App.loggedIn = false;
      App.showLanding();
      App.toast("Your session has expired. Please sign in again.", "warning");
    });
  },

  setMode(mode) {
    const isLogin = mode === "login";
    document.getElementById("tab-login").classList.toggle("active", isLogin);
    document.getElementById("tab-register").classList.toggle("active", !isLogin);
    document.getElementById("tab-login").setAttribute("aria-selected", String(isLogin));
    document.getElementById("tab-register").setAttribute("aria-selected", String(!isLogin));
    document.getElementById("login-form").hidden = !isLogin;
    document.getElementById("register-form").hidden = isLogin;
    document.getElementById("auth-title").textContent = isLogin ? "Welcome back" : "Create your account";
    document.getElementById("auth-subtitle").textContent = isLogin
      ? "Sign in to see your household's electricity monitor."
      : "Set up your household in under a minute.";
  },

  async checkExistingSession() {
    if (!API.getToken()) return false;
    try {
      const data = await API.getMe();
      this.currentUser = data.user;
      this.currentHousehold = data.household;
      this.updateSidebarProfile();
      return true;
    } catch (err) {
      API.clearToken();
      return false;
    }
  },

  validateLogin(form) {
    return App.validate([
      { id: "login-email", ok: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: "Enter a valid email address." },
      { id: "login-password", ok: (v) => v.length > 0, message: "Enter your password." }
    ]);
  },

  async handleLogin(e) {
    e.preventDefault();
    const form = e.target;
    if (!this.validateLogin(form)) return;

    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const submitBtn = form.querySelector('button[type="submit"]');

    try {
      submitBtn.disabled = true;
      submitBtn.textContent = "Signing in…";
      const res = await API.login(email.trim(), password);
      API.setToken(res.token);
      this.currentUser = res.user;
      this.currentHousehold = res.household;
      this.updateSidebarProfile();
      App.toast(`Welcome back, ${res.user.full_name}!`, "success");
      await App.enterApp();
    } catch (err) {
      App.toast(err.message || "Invalid email or password", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Sign In";
    }
  },

  validateRegister() {
    return App.validate([
      { id: "reg-name", ok: (v) => v.trim().length > 0, message: "Enter your full name." },
      { id: "reg-email", ok: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), message: "Enter a valid email address." },
      { id: "reg-password", ok: (v) => v.length >= 6, message: "Password must be at least 6 characters." },
      { id: "reg-members", ok: (v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 50, message: "Members must be a whole number from 1 to 50." },
      { id: "reg-tariff", ok: (v) => Number(v) > 0 && Number(v) <= 100, message: "Tariff must be between 0.1 and 100." }
    ]);
  },

  async handleRegister(e) {
    e.preventDefault();
    const form = e.target;
    if (!this.validateRegister()) return;

    const name = document.getElementById("reg-name").value.trim();
    const email = document.getElementById("reg-email").value.trim();
    const password = document.getElementById("reg-password").value;
    const members = parseInt(document.getElementById("reg-members").value, 10);
    const tariff = parseFloat(document.getElementById("reg-tariff").value);
    const localityInput = form.querySelector('input[name="locality_type"]:checked');
    const locality_type = localityInput ? localityInput.value : "urban";
    const submitBtn = form.querySelector('button[type="submit"]');

    try {
      submitBtn.disabled = true;
      submitBtn.textContent = "Creating account…";
      const res = await API.register({
        full_name: name,
        email,
        password,
        household_name: `${name}'s Home`,
        occupants: members,
        tariff_rate: tariff,
        locality_type,
        currency_symbol: "₹",
        grid_region: "india_cea"
      });
      API.setToken(res.token);
      this.currentUser = res.user;
      this.currentHousehold = res.household;
      this.updateSidebarProfile();
      App.toast("Account created. Welcome to Electricity Consumption Monitor!", "success");
      form.reset();
      await App.enterApp("appliances");
    } catch (err) {
      App.toast(err.message || "Failed to create account", "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Create Account & Begin";
    }
  },

  async handleLogout() {
    try {
      await API.logout();
    } catch (err) {
      console.warn("Logout error:", err);
    }
    this.currentUser = null;
    this.currentHousehold = null;
    App.loggedIn = false;
    App.state.audit = null;
    App.state.detective = null;
    App.showLanding();
    App.toast("You have been signed out.", "success");
  },

  updateSidebarProfile() {
    if (!this.currentUser) return;
    const name = this.currentUser.full_name || "User";
    document.getElementById("sidebar-user-name").textContent = name;
    document.getElementById("sidebar-user-email").textContent = this.currentUser.email || "";
    document.getElementById("user-avatar-initial").textContent = name.charAt(0).toUpperCase();
  }
};

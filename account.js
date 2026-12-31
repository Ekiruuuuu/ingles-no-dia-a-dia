(() => {
  const $ = id => document.getElementById(id);
  const t = (key, values) => window.appI18n.t(key, values);
  const accountStatus = $("accountStatus");
  const signedOut = $("signedOut");
  const signedIn = $("signedIn");
  const learningHub = $("learningHub");
  const assessmentPanel = $("assessmentPanel");
  const assessmentQuestions = $("assessmentQuestions");
  const assessmentResult = $("assessmentResult");
  const assessmentStatus = $("assessmentStatus");
  const submitAssessment = $("submitAssessment");
  const authDialog = $("authDialog");
  const authForm = $("authForm");
  const authMessage = $("authMessage");
  const authEmail = $("authEmail");
  const authPassword = $("authPassword");
  const authPasswordConfirm = $("authPasswordConfirm");
  const confirmPasswordField = $("confirmPasswordField");
  const privacyConsentField = $("privacyConsentField");
  const privacyConsent = $("privacyConsent");
  const displayName = $("displayName");
  const displayNameField = $("displayNameField");
  const certificateDialog = $("certificateDialog");
  const authUrl = document.querySelector('meta[name="supabase-url"]').content.trim();
  const anonKey = document.querySelector('meta[name="supabase-anon-key"]').content.trim();
  const translationUrl = document.querySelector('meta[name="translation-api-url"]').content.trim();
  const assessmentUrl = translationUrl.replace(/\/api\/translate\/?$/, "/api/assessment");
  const expiredConfirmationLink = (() => {
    const searchError = new URLSearchParams(window.location.search).get("error_code");
    const hashError = new URLSearchParams(window.location.hash.slice(1)).get("error_code");
    return searchError === "otp_expired" || hashError === "otp_expired";
  })();
  const supabaseReady = (() => {
    try {
      const url = new URL(authUrl);
      return url.protocol === "https:" &&
        url.hostname.endsWith(".supabase.co") &&
        !authUrl.includes("YOUR-PROJECT") &&
        anonKey.length > 20 &&
        !anonKey.includes("YOUR-SUPABASE-ANON-KEY");
    } catch (error) {
      return false;
    }
  })();
  const assessmentReady = (() => {
    try {
      const url = new URL(assessmentUrl);
      return url.pathname === "/api/assessment" &&
        url.protocol === "https:" &&
        !translationUrl.includes("YOUR-VERCEL-PROJECT");
    } catch (error) {
      return false;
    }
  })();

  const levelNameKeys = {
    A1: "levelBeginner",
    A2: "levelBasic",
    B1: "levelIntermediate",
    B2: "levelUpperIntermediate",
    C1: "levelAdvanced"
  };
  let supabaseClient = null;
  let currentSession = null;
  let currentDisplayName = "";
  let authMode = "signin";
  let canResendConfirmation = false;
  let activeTest = null;
  let activeCertificate = null;
  let currentProgress = null;
  let lastTestResult = null;
  let currentLessonLevel = null;
  let lessonLevels = [];
  let lessonsBusy = false;
  let lessonStreak = null;
  let assessmentBusy = false;
  const accountMessage = { key: "accountLoading", values: {} };
  const authMessageState = { key: "", values: {} };
  const learningMessageState = { key: "", values: {} };
  const assessmentMessageState = { key: "", values: {} };

  const setTranslatedMessage = (element, state, key, values = {}) => {
    state.key = key;
    state.values = values;
    element.textContent = key ? t(key, values) : "";
  };
  const setAccountMessage = (key, values) => setTranslatedMessage(accountStatus, accountMessage, key, values);
  const setAuthMessage = (key, values) => setTranslatedMessage(authMessage, authMessageState, key, values);
  const setLearningMessage = (key, values) => setTranslatedMessage($("learningStatus"), learningMessageState, key, values);
  const setAssessmentMessage = (key, values) => setTranslatedMessage(assessmentStatus, assessmentMessageState, key, values);
  const getLevelName = level => t(levelNameKeys[level] || "levelBeginner");

  const authEmailErrorKey = (error, fallbackKey) => {
    if (!error) return fallbackKey;
    const status = error.status;
    const code = String(error.code || "").toLowerCase();
    const message = String(error.message || "").toLowerCase();
    console.warn("Supabase auth email error:", { status, code });
    if (status === 429 || code.includes("rate_limit") || /rate limit|too many requests|for security purposes/i.test(message)) {
      return "emailRateLimited";
    }
    if (code === "email_address_invalid" || /invalid email|unable to validate email/i.test(message)) {
      return "emailInvalid";
    }
    if (code === "email_provider_disabled" || /email.*disabled|signups not allowed/i.test(message)) {
      return "emailServiceDisabled";
    }
    if (code === "user_already_exists" || /already registered|already exists/i.test(message)) {
      return "authUserExists";
    }
    if (code === "weak_password" || /password should be/i.test(message)) {
      return "authWeakPassword";
    }
    return fallbackKey;
  };

  const makeElement = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };

  const setAuthMode = (mode, clearMessage = true) => {
    authMode = mode;
    const isSignup = mode === "signup";
    const isPasswordUpdate = mode === "update_password";
    const isConfirmationResend = mode === "resend_confirmation";
    $("authTitle").textContent = isPasswordUpdate
      ? t("authNewPasswordTitle")
      : isSignup
        ? t("authCreateTitle")
        : isConfirmationResend
          ? t("authConfirmTitle")
          : t("signIn");
    $("authSubmit").textContent = isPasswordUpdate ? t("authSavePassword") : isSignup ? t("createAccount") : t("signIn");
    $("authSubmit").hidden = isConfirmationResend;
    $("toggleAuthMode").textContent = isSignup ? t("authToggleExisting") : t("authToggleCreate");
    $("toggleAuthMode").hidden = isPasswordUpdate || isConfirmationResend;
    displayNameField.hidden = !isSignup;
    displayName.required = isSignup;
    privacyConsentField.hidden = !isSignup;
    privacyConsent.required = isSignup;
    $("authEmailField").hidden = isPasswordUpdate;
    authEmail.required = !isPasswordUpdate;
    $("authPasswordField").hidden = isConfirmationResend;
    authPassword.required = !isConfirmationResend;
    confirmPasswordField.hidden = !isPasswordUpdate;
    authPasswordConfirm.required = isPasswordUpdate;
    authPassword.autocomplete = isSignup || isPasswordUpdate ? "new-password" : "current-password";
    $("resetPassword").hidden = isSignup || isPasswordUpdate || isConfirmationResend;
    $("resendConfirmation").hidden = isSignup || isPasswordUpdate || (!canResendConfirmation && !isConfirmationResend);
    $("resendConfirmation").classList.toggle("primary", isConfirmationResend);
    if (clearMessage) setAuthMessage("");
  };

  const updateSignedInState = async session => {
    currentSession = session;
    const user = session && session.user;
    signedOut.hidden = !!user;
    signedIn.hidden = !user;
    learningHub.hidden = !user;

    if (!user) {
      assessmentPanel.hidden = true;
      activeTest = null;
      currentDisplayName = "";
      lessonLevels = [];
      applyLevelButtons();
      setAccountMessage("accountLoggedOut");
      return;
    }

    $("exportData").disabled = !assessmentReady;
    $("deleteAccount").disabled = !assessmentReady;
    $("accountEmail").textContent = user.email || "";
    currentDisplayName = user.user_metadata && user.user_metadata.display_name || user.email || "Aluno";
    $("accountName").textContent = currentDisplayName;
    setAccountMessage("accountLoadingProgress");

    const profileResponse = await supabaseClient
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    if (profileResponse.error) throw profileResponse.error;
    if (profileResponse.data && profileResponse.data.display_name) {
      currentDisplayName = profileResponse.data.display_name;
      $("accountName").textContent = currentDisplayName;
    }

    if (assessmentReady) {
      const progress = await callAssessment({ action: "list" });
      renderProgress(progress);
      await loadLessons();
      setLearningMessage("");
    } else {
      renderProgress({ attempts: [], certificates: [] });
      lessonLevels = [];
      applyLevelButtons();
      setLearningMessage("learningApiUnavailable");
    }
    setAccountMessage("accountConnected");
  };

  const getSession = async () => {
    const response = await supabaseClient.auth.getSession();
    if (response.error) throw response.error;
    await updateSignedInState(response.data.session);
  };

  const callAssessment = async payload => {
    if (!currentSession || !currentSession.access_token) {
      const error = new Error("Entre na sua conta para continuar.");
      error.code = "auth_required";
      throw error;
    }

    let response;
    try {
      response = await fetch(assessmentUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${currentSession.access_token}`
        },
        body: JSON.stringify(payload)
      });
    } catch (error) {
      const connectionError = new Error("Não foi possível conectar ao serviço de testes.");
      connectionError.code = "connection_error";
      throw connectionError;
    }

    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error("O serviço de testes retornou uma resposta inválida.");
    }
    if (!response.ok) {
      const error = new Error(result.error || "Não foi possível concluir a solicitação.");
      error.code = result.code;
      throw error;
    }
    return result;
  };

  const assessmentErrorMessage = error => {
    if (error && error.code === "auth_required") return "assessmentSessionExpired";
    if (error && error.code === "assessment_not_ready") return "assessmentNotReady";
    if (error && error.code === "invalid_test") return "assessmentInvalidTest";
    if (error && error.code === "invalid_answers") return "assessmentInvalidAnswers";
    if (error && error.code === "service_unavailable") return "assessmentServiceUnavailable";
    if (error && error.code === "connection_error") return "assessmentConnectionError";
    if (error && error.code === "level_locked") return "levelLockedError";
    if (error && error.code === "lessons_incomplete") return "lessonsIncompleteError";
    if (error && error.code === "lesson_out_of_order") return "lessonOutOfOrderError";
    if (error && error.code === "lesson_not_found") return "lessonNotFoundError";
    return "assessmentGenericError";
  };

  const renderProgress = progress => {
    const attempts = Array.isArray(progress.attempts) ? progress.attempts : [];
    const certificates = Array.isArray(progress.certificates) ? progress.certificates : [];
    currentProgress = { attempts, certificates };
    $("attemptCount").textContent = String(attempts.length);
    $("certificateCount").textContent = String(certificates.length);

    const certificateList = $("certificateList");
    certificateList.replaceChildren();
    if (!certificates.length) {
      certificateList.append(makeElement("li", t("noCertificates"), "hint"));
    } else {
      certificates.forEach(certificate => {
        const item = makeElement("li", null, "list-item");
        const details = makeElement("span", `${certificate.level} · ${certificate.score}% · ${formatDate(certificate.issued_at)}`);
        const button = makeElement("button", t("certificateView"));
        button.type = "button";
        button.addEventListener("click", () => openCertificate(certificate));
        item.append(details, button);
        certificateList.append(item);
      });
    }

    const attemptList = $("attemptList");
    attemptList.replaceChildren();
    if (!attempts.length) {
      attemptList.append(makeElement("li", t("noResults"), "hint"));
    } else {
      attempts.slice(0, 10).forEach(attempt => {
        const result = t(attempt.passed ? "attemptPassed" : "attemptKeepPracticing");
        attemptList.append(makeElement(
          "li",
          `${attempt.level} · ${attempt.score}% · ${result} · ${formatDate(attempt.created_at)}`,
          "list-item"
        ));
      });
    }
  };

  const formatDate = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(window.appI18n.locale);
  };

  const createCertificateContent = (container, certificate) => {
    container.replaceChildren();
    container.append(makeElement("p", t("certificateEyebrow"), "eyebrow"));
    container.append(makeElement("h2", t("certificateMilestone")));
    container.append(makeElement("p", t("certificateAwarded")));
    container.append(makeElement("p", currentDisplayName, "certificate-name"));
    container.append(makeElement(
      "p",
      t("certificateFor", {
        level: certificate.level,
        levelName: getLevelName(certificate.level),
        score: certificate.score
      })
    ));
    container.append(makeElement("p", t("certificateIssued", {
      date: formatDate(certificate.issued_at),
      code: certificate.certificate_code
    }), "certificate-code"));
    container.append(makeElement(
      "p",
      t("certificateDisclaimer"),
      "hint"
    ));
  };

  const openCertificate = certificate => {
    activeCertificate = certificate;
    createCertificateContent($("certificatePreview"), certificate);
    createCertificateContent($("certificatePrint"), certificate);
    certificateDialog.showModal();
  };

  const updateAnswerProgress = () => {
    if (!activeTest) return;
    const answered = activeTest.questions.filter(question =>
      document.querySelector(`input[name="answer-${question.id}"]:checked`)
    ).length;
    $("assessmentProgress").textContent = t("answeredProgress", { answered, total: activeTest.questions.length });
    submitAssessment.disabled = assessmentBusy || answered !== activeTest.questions.length;
  };

  const renderTest = (test, preserveAnswers = false) => {
    const selectedAnswers = new Map();
    if (preserveAnswers && activeTest) {
      activeTest.questions.forEach(question => {
        const selected = document.querySelector(`input[name="answer-${question.id}"]:checked`);
        if (selected) selectedAnswers.set(question.id, selected.value);
      });
    }
    activeTest = test;
    assessmentQuestions.replaceChildren();
    assessmentQuestions.hidden = false;
    assessmentResult.hidden = true;
    assessmentResult.replaceChildren();
    setAssessmentMessage("testInstructions");

    test.questions.forEach((question, questionIndex) => {
      const fieldset = makeElement("fieldset", null, "test-question");
      const legend = makeElement("legend", `${questionIndex + 1}. ${question.question}`);
      fieldset.append(legend);
      question.options.forEach((option, optionIndex) => {
        const label = makeElement("label", null, "answer-option");
        const input = document.createElement("input");
        input.type = "radio";
        input.name = `answer-${question.id}`;
        input.value = String(optionIndex);
        input.checked = selectedAnswers.get(question.id) === input.value;
        input.addEventListener("change", updateAnswerProgress);
        label.append(input, makeElement("span", option));
        fieldset.append(label);
      });
      assessmentQuestions.append(fieldset);
    });

    $("assessmentHeading").textContent = t("testTitle", { level: test.level, levelName: getLevelName(test.level) });
    $("submitAssessment").textContent = t("submitAnswers");
    $("submitAssessment").disabled = true;
    assessmentPanel.hidden = false;
    updateAnswerProgress();
    assessmentPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const startTest = async level => {
    if (!assessmentReady || assessmentBusy) return;
    assessmentBusy = true;
    lastTestResult = null;
    document.querySelectorAll(".startTest").forEach(button => { button.disabled = true; });
    setLearningMessage("testPreparing");
    try {
      const test = await callAssessment({ action: "start", level });
      if (!Array.isArray(test.questions) || test.questions.length !== 10 || !test.testToken) {
        throw new Error("Invalid assessment response.");
      }
      setLearningMessage("");
      renderTest(test);
    } catch (error) {
      setLearningMessage(assessmentErrorMessage(error));
    } finally {
      assessmentBusy = false;
      applyLevelButtons();
    }
  };

  const submitTest = async () => {
    if (!activeTest || assessmentBusy) return;
    const answers = activeTest.questions.map(question => {
      const selected = document.querySelector(`input[name="answer-${question.id}"]:checked`);
      return selected ? { questionId: question.id, choiceIndex: Number(selected.value) } : null;
    });
    if (answers.some(answer => !answer)) {
      setAssessmentMessage("testQuestionsRequired");
      return;
    }

    assessmentBusy = true;
    submitAssessment.disabled = true;
    document.querySelectorAll("#assessmentQuestions input").forEach(input => { input.disabled = true; });
    setAssessmentMessage("testCorrecting");
    try {
      const result = await callAssessment({
        action: "submit",
        testToken: activeTest.testToken,
        answers
      });
      showTestResult(result);
      try {
        await refreshProgress();
      } catch (error) {
        setAccountMessage("accountSavedNoRefresh");
      }
    } catch (error) {
      setAssessmentMessage(assessmentErrorMessage(error));
      document.querySelectorAll("#assessmentQuestions input").forEach(input => { input.disabled = false; });
      updateAnswerProgress();
    } finally {
      assessmentBusy = false;
      if (activeTest) updateAnswerProgress();
      else submitAssessment.disabled = true;
    }
  };

  const showTestResult = result => {
    lastTestResult = result;
    const attempt = result.attempt;
    if (!attempt) throw new Error("Assessment response has no attempt.");
    assessmentQuestions.hidden = true;
    assessmentResult.replaceChildren();
    assessmentResult.hidden = false;
    setAssessmentMessage("");
    assessmentResult.append(makeElement("h3", t(attempt.passed ? "testPassed" : "testKeepGoing")));
    assessmentResult.append(makeElement(
      "p",
      t("testScore", {
        correct: attempt.correct_count,
        total: attempt.question_count,
        score: attempt.score,
        passMark: result.passMark
      })
    ));


    if (Array.isArray(result.weakTopics) && result.weakTopics.length) {
      const revise = makeElement("div", null, "revise-topics");
      revise.append(makeElement("p", t("reviseTopicsTitle")));
      const list = makeElement("ul", null);
      result.weakTopics.forEach(item => {
        list.append(makeElement("li", `${t("topic_" + item.topic)} (${item.missed})`));
      });
      revise.append(list);
      assessmentResult.append(revise);
    }

    if (result.certificate) {
      const certificateButton = makeElement("button", t("viewPrintCertificate"));
      certificateButton.type = "button";
      certificateButton.addEventListener("click", () => openCertificate(result.certificate));
      assessmentResult.append(certificateButton);
    } else {
      assessmentResult.append(makeElement("p", t("retryMessage"), "hint"));
    }
    activeTest = null;
    $("assessmentProgress").textContent = t("completedProgress", { total: attempt.question_count });
    submitAssessment.disabled = true;
  };

  const lessonText = value => (value && (value[window.appI18n.language] || value.pt)) || "";
  const findLevel = level => lessonLevels.find(item => item.level === level);

  const levelStatusKey = item => {
    if (item.passed) return "levelStatusPassed";
    if (!item.unlocked) return "levelStatusLocked";
    if (item.canStart) return "levelStatusReady";
    return item.lessonsCompleted > 0 ? "levelStatusInProgress" : "levelStatusStart";
  };

  const renderLevelStatus = () => {
    document.querySelectorAll(".level-status").forEach(element => {
      const item = findLevel(element.dataset.statusFor);
      element.textContent = item
        ? t(levelStatusKey(item), { done: item.lessonsCompleted, total: item.lessonsTotal })
        : "";
    });
  };

  const applyLevelButtons = () => {
    document.querySelectorAll(".startTest").forEach(button => {
      const item = findLevel(button.dataset.level);
      button.disabled = !assessmentReady || assessmentBusy || !item || !item.canStart;
    });
    document.querySelectorAll(".openLessons").forEach(button => {
      const item = findLevel(button.dataset.level);
      button.disabled = !assessmentReady || !item || !item.unlocked;
    });
    renderLevelStatus();
  };

  const renderLessonPanel = level => {
    const item = findLevel(level);
    if (!item) return;
    $("lessonHeading").textContent = t("lessonsHeading", { level, levelName: getLevelName(level) });
    $("lessonProgress").textContent = t("lessonsProgress", { done: item.lessonsCompleted, total: item.lessonsTotal });
    $("lessonStatus").textContent = !item.unlocked
      ? t("levelStatusLocked")
      : item.canStart ? t("lessonsAllDone") : t("lessonsFirstHint");

    const startButton = $("startLevelTest");
    startButton.textContent = t("startTest");
    startButton.disabled = !assessmentReady || assessmentBusy || !item.canStart;

    const list = $("lessonList");
    list.replaceChildren();
    item.lessons.forEach(lesson => {
      const card = makeElement("article", null, "lesson");
      card.append(makeElement("h3", `${lesson.position}. ${lessonText(lesson.title)}`));
      lessonText(lesson.body).split(/\n\s*\n/).forEach(paragraph => {
        if (paragraph.trim()) card.append(makeElement("p", paragraph.trim()));
      });
      if (lesson.completed) {
        card.append(makeElement("p", t("lessonDone"), "lesson-done"));
      } else {
        const button = makeElement("button", t(lesson.locked ? "lessonLocked" : "markLessonDone"));
        button.type = "button";
        button.disabled = lesson.locked || lessonsBusy || !item.unlocked;
        button.addEventListener("click", () => completeLesson(lesson.id));
        card.append(button);
      }
      list.append(card);
    });
  };

  // The learner's own calendar date, so a day ends at their midnight.
  const todayLocal = () => {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${now.getFullYear()}-${month}-${day}`;
  };

  const renderStreak = () => {
    const panel = $("streakPanel");
    if (!panel) return;
    if (!lessonStreak || !assessmentReady || !currentSession) {
      panel.hidden = true;
      return;
    }
    const days = lessonStreak.current;
    let text;
    if (lessonStreak.todayDone) {
      text = t("streakDone", { days });
    } else if (days === 0) {
      text = t("streakStart");
    } else {
      text = new Date().getHours() >= 18
        ? t("streakReminderEvening", { days })
        : t("streakReminderDay", { days });
    }
    panel.hidden = false;
    $("streakText").textContent = text;
  };

  const loadLessons = async () => {
    if (!currentSession || !assessmentReady) {
      lessonLevels = [];
      lessonStreak = null;
      applyLevelButtons();
      renderStreak();
      return;
    }
    const result = await callAssessment({ action: "list_lessons", localDate: todayLocal() });
    lessonLevels = Array.isArray(result.levels) ? result.levels : [];
    lessonStreak = result.streak || null;
    applyLevelButtons();
    renderStreak();
    if (currentLessonLevel) renderLessonPanel(currentLessonLevel);
  };

  const completeLesson = async lessonId => {
    if (lessonsBusy) return;
    lessonsBusy = true;
    let errorKey = "";
    try {
      await callAssessment({ action: "complete_lesson", lessonId, localDate: todayLocal() });
      await loadLessons();
    } catch (error) {
      errorKey = assessmentErrorMessage(error);
    } finally {
      lessonsBusy = false;
      if (currentLessonLevel) renderLessonPanel(currentLessonLevel);
      if (errorKey) $("lessonStatus").textContent = t(errorKey);
    }
  };

  const openLessonPanel = async level => {
    currentLessonLevel = level;
    $("lessonPanel").hidden = false;
    // If the lesson data isn't in memory, load it again before drawing the panel.
    if (!findLevel(level)) {
      try {
        await loadLessons();
      } catch (error) {
        // handled below
      }
    }
    if (findLevel(level)) {
      renderLessonPanel(level);
    } else {
      $("lessonStatus").textContent = t("lessonsLoadFailed");
    }
    $("lessonPanel").scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const refreshProgress = async () => {
    if (!currentSession || !assessmentReady) return;
    const progress = await callAssessment({ action: "list" });
    renderProgress(progress);
    await loadLessons();
  };

  const openAuth = mode => {
    setAuthMode(mode);
    authDialog.showModal();
    if (mode === "signup") displayName.focus();
    else if (mode === "update_password") authPassword.focus();
    else authEmail.focus();
  };
  const authRedirectUrl = () => `${window.location.origin}${window.location.pathname}`;

  document.addEventListener("app-language-change", () => {
    setAccountMessage(accountMessage.key, accountMessage.values);
    setAuthMode(authMode, false);
    setAuthMessage(authMessageState.key, authMessageState.values);
    setLearningMessage(learningMessageState.key, learningMessageState.values);
    const previousAssessmentMessage = { ...assessmentMessageState };
    if (activeTest && !assessmentBusy) renderTest(activeTest, true);
    else if (lastTestResult) showTestResult(lastTestResult);
    setAssessmentMessage(previousAssessmentMessage.key, previousAssessmentMessage.values);
    if (currentProgress) renderProgress(currentProgress);
    renderLevelStatus();
    renderStreak();
    if (currentLessonLevel) renderLessonPanel(currentLessonLevel);
    if (certificateDialog.open && activeCertificate) {
      createCertificateContent($("certificatePreview"), activeCertificate);
      createCertificateContent($("certificatePrint"), activeCertificate);
    }
  });

  if (!supabaseReady) {
    setAccountMessage("accountNotConfigured");
    $("openSignup").disabled = true;
    $("openSignin").disabled = true;
    document.querySelectorAll(".startTest").forEach(button => { button.disabled = true; });
  } else if (!window.supabase || typeof window.supabase.createClient !== "function") {
    setAccountMessage("accountLibraryError");
    $("openSignup").disabled = true;
    $("openSignin").disabled = true;
    document.querySelectorAll(".startTest").forEach(button => { button.disabled = true; });
  } else {
    supabaseClient = window.supabase.createClient(authUrl, anonKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
    });

    $("openSignup").disabled = false;
    $("openSignin").disabled = false;
    document.querySelectorAll(".startTest").forEach(button => {
      button.disabled = true;
      button.addEventListener("click", () => startTest(button.dataset.level));
    });
    $("openSignup").addEventListener("click", () => openAuth("signup"));
    $("openSignin").addEventListener("click", () => openAuth("signin"));
    $("closeAuth").addEventListener("click", () => authDialog.close());
    $("toggleAuthMode").addEventListener("click", () => setAuthMode(authMode === "signin" ? "signup" : "signin"));
    $("closeCertificate").addEventListener("click", () => certificateDialog.close());
    $("printCertificate").addEventListener("click", () => window.print());
    $("backToLevels").addEventListener("click", () => {
      assessmentPanel.hidden = true;
      learningHub.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    submitAssessment.addEventListener("click", submitTest);
    document.querySelectorAll(".openLessons").forEach(button => {
      button.addEventListener("click", () => openLessonPanel(button.dataset.level));
    });
    $("startLevelTest").addEventListener("click", () => {
      if (currentLessonLevel) startTest(currentLessonLevel);
    });
    $("backFromLessons").addEventListener("click", () => {
      $("lessonPanel").hidden = true;
      currentLessonLevel = null;
      learningHub.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    $("signOut").addEventListener("click", async () => {
      $("signOut").disabled = true;
      try {
        const response = await supabaseClient.auth.signOut();
        if (response.error) setAccountMessage("signOutFailed");
        else setAccountMessage("signedOut");
      } catch (error) {
        setAccountMessage("signOutConnectionFailed");
      } finally {
        $("signOut").disabled = false;
      }
    });

    authForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (authMode === "resend_confirmation") {
        $("resendConfirmation").click();
        return;
      }
      $("authSubmit").disabled = true;
      setAuthMessage(
        authMode === "signup"
          ? "authCreateLoading"
          : authMode === "update_password"
            ? "authUpdatePasswordLoading"
            : "authSignInLoading"
      );
      try {
        if (authMode === "signup") {
          const response = await supabaseClient.auth.signUp({
            email: authEmail.value.trim(),
            password: authPassword.value,
            options: {
              data: {
                display_name: displayName.value.trim(),
                privacy_notice_version: "v1",
                privacy_accepted_at: new Date().toISOString()
              },
              emailRedirectTo: authRedirectUrl()
            }
          });
          if (response.error) throw response.error;
          if (response.data.session) {
            authDialog.close();
            setAuthMessage("");
          } else {
            canResendConfirmation = true;
            setAuthMode("resend_confirmation", false);
            setAuthMessage("authCreatedConfirm");
          }
        } else {
          if (authMode === "update_password") {
            if (authPassword.value !== authPasswordConfirm.value) {
              setAuthMessage("passwordMismatch");
              return;
            }
            const response = await supabaseClient.auth.updateUser({ password: authPassword.value });
            if (response.error) throw response.error;
            authDialog.close();
            setAccountMessage("passwordUpdated");
          } else {
            const response = await supabaseClient.auth.signInWithPassword({
              email: authEmail.value.trim(),
              password: authPassword.value
            });
            if (response.error) throw response.error;
            authDialog.close();
            setAuthMessage("");
          }
        }
      } catch (error) {
        if (error && (error.code === "email_not_confirmed" || /email not confirmed/i.test(error.message || ""))) {
          canResendConfirmation = true;
          setAuthMode("resend_confirmation", false);
          setAuthMessage("authEmailNotConfirmed");
        } else {
          setAuthMessage(authEmailErrorKey(error, "authSubmitFailed"));
        }
      } finally {
        $("authSubmit").disabled = false;
      }
    });

    $("resendConfirmation").addEventListener("click", async () => {
      const email = authEmail.value.trim();
      if (!email) {
        setAuthMessage("authResendEnterEmail");
        authEmail.focus();
        return;
      }

      const resendButton = $("resendConfirmation");
      resendButton.disabled = true;
      setAuthMessage("authResendLoading");
      try {
        const response = await supabaseClient.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: authRedirectUrl() }
        });
        if (response.error) throw response.error;
        canResendConfirmation = true;
        setAuthMessage("authResent");
      } catch (error) {
        setAuthMessage(authEmailErrorKey(error, "authResendFailed"));
      } finally {
        resendButton.disabled = false;
      }
    });

    $("resetPassword").addEventListener("click", async () => {
      if (!authEmail.value.trim()) {
        setAuthMessage("resetEnterEmail");
        authEmail.focus();
        return;
      }
      $("resetPassword").disabled = true;
      setAuthMessage("resetLoading");
      try {
        const response = await supabaseClient.auth.resetPasswordForEmail(authEmail.value.trim(), {
          redirectTo: authRedirectUrl()
        });
        setAuthMessage(response.error ? authEmailErrorKey(response.error, "resetFailed") : "resetSent");
      } catch (error) {
        setAuthMessage(authEmailErrorKey(error, "resetFailed"));
      } finally {
        $("resetPassword").disabled = false;
      }
    });

    $("exportData").addEventListener("click", async () => {
      $("exportData").disabled = true;
      try {
        const progress = await callAssessment({ action: "list" });
        const profile = await supabaseClient.from("profiles").select("display_name").eq("id", currentSession.user.id).maybeSingle();
        if (profile.error) throw profile.error;
        const exportData = {
          exportedAt: new Date().toISOString(),
          email: currentSession.user.email,
          displayName: profile.data && profile.data.display_name || currentDisplayName,
          attempts: progress.attempts,
          certificates: progress.certificates,
          lessonProgress: lessonLevels.map(item => ({
            level: item.level,
            unlocked: item.unlocked,
            passed: item.passed,
            lessonsCompleted: item.lessonsCompleted,
            lessonsTotal: item.lessonsTotal
          }))
        };
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "meus-dados-ingles-no-dia-a-dia.json";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setAccountMessage("exportSuccess");
      } catch (error) {
        setAccountMessage("exportFailed");
      } finally {
        $("exportData").disabled = false;
      }
    });

    $("deleteAccount").addEventListener("click", async () => {
      if (!window.confirm(t("deleteConfirm"))) return;
      $("deleteAccount").disabled = true;
      try {
        await callAssessment({ action: "delete_account" });
        await supabaseClient.auth.signOut({ scope: "local" });
        setAccountMessage("accountDeleted");
      } catch (error) {
        setAccountMessage(assessmentErrorMessage(error));
      } finally {
        $("deleteAccount").disabled = false;
      }
    });

    supabaseClient.auth.onAuthStateChange((event, session) => {
      currentSession = session;
      window.setTimeout(() => {
        if (event === "PASSWORD_RECOVERY") openAuth("update_password");
        updateSignedInState(session).catch(error => {
          console.error("Could not load learner account data.");
          setAccountMessage("accountProgressFailed");
        });
      }, 0);
    });

    getSession().catch(error => {
      console.error("Could not initialize learner account.");
      setAccountMessage("accountInitializeFailed");
    });

    if (expiredConfirmationLink) {
      canResendConfirmation = true;
      openAuth("resend_confirmation");
      setAuthMessage("authConfirmationExpired");
    }
  }
})();

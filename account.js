(() => {
  const $ = id => document.getElementById(id);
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

  const levelNames = {
    A1: "Iniciante",
    A2: "Básico",
    B1: "Intermediário",
    B2: "Intermediário avançado",
    C1: "Avançado"
  };
  let supabaseClient = null;
  let currentSession = null;
  let currentDisplayName = "";
  let authMode = "signin";
  let activeTest = null;
  let assessmentBusy = false;

  const setAccountMessage = message => {
    accountStatus.textContent = message;
  };

  const setAuthMessage = message => {
    authMessage.textContent = message;
  };

  const makeElement = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };

  const setAuthMode = mode => {
    authMode = mode;
    const isSignup = mode === "signup";
    const isPasswordUpdate = mode === "update_password";
    $("authTitle").textContent = isPasswordUpdate ? "Criar nova senha" : isSignup ? "Criar sua conta" : "Entrar";
    $("authSubmit").textContent = isPasswordUpdate ? "Salvar nova senha" : isSignup ? "Criar conta" : "Entrar";
    $("toggleAuthMode").textContent = isSignup ? "Já tenho uma conta" : "Criar uma conta";
    $("toggleAuthMode").hidden = isPasswordUpdate;
    displayNameField.hidden = !isSignup;
    displayName.required = isSignup;
    privacyConsentField.hidden = !isSignup;
    privacyConsent.required = isSignup;
    $("authEmailField").hidden = isPasswordUpdate;
    authEmail.required = !isPasswordUpdate;
    confirmPasswordField.hidden = !isPasswordUpdate;
    authPasswordConfirm.required = isPasswordUpdate;
    authPassword.autocomplete = isSignup || isPasswordUpdate ? "new-password" : "current-password";
    $("resetPassword").hidden = isSignup || isPasswordUpdate;
    setAuthMessage("");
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
      setAccountMessage("Crie uma conta ou entre para salvar seu progresso.");
      return;
    }

    $("exportData").disabled = !assessmentReady;
    $("deleteAccount").disabled = !assessmentReady;
    $("accountEmail").textContent = user.email || "";
    currentDisplayName = user.user_metadata && user.user_metadata.display_name || user.email || "Aluno";
    $("accountName").textContent = currentDisplayName;
    setAccountMessage("Carregando seu progresso…");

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
      $("learningStatus").textContent = "";
    } else {
      renderProgress({ attempts: [], certificates: [] });
      $("learningStatus").textContent = "Os testes serão liberados quando a API do Vercel estiver configurada.";
    }
    setAccountMessage("Conta conectada. Seu progresso fica salvo na sua conta.");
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
    if (error && error.code === "auth_required") return "Sua sessão expirou. Entre novamente.";
    if (error && error.code === "assessment_not_ready") return "Este nível ainda está sendo preparado. Tente novamente mais tarde.";
    if (error && error.code === "invalid_test") return "Este teste expirou. Inicie um novo teste.";
    if (error && error.code === "invalid_answers") return "Responda às 10 questões antes de enviar.";
    if (error && error.code === "service_unavailable") return "O serviço ainda não está configurado. Confira as instruções de implantação.";
    if (error && error.code === "connection_error") return error.message;
    return "Não foi possível concluir. Verifique sua conexão e tente novamente.";
  };

  const renderProgress = progress => {
    const attempts = Array.isArray(progress.attempts) ? progress.attempts : [];
    const certificates = Array.isArray(progress.certificates) ? progress.certificates : [];
    $("attemptCount").textContent = String(attempts.length);
    $("certificateCount").textContent = String(certificates.length);

    const certificateList = $("certificateList");
    certificateList.replaceChildren();
    if (!certificates.length) {
      certificateList.append(makeElement("li", "Você ainda não tem certificados. Passe em um teste para ganhar o primeiro.", "hint"));
    } else {
      certificates.forEach(certificate => {
        const item = makeElement("li", null, "list-item");
        const details = makeElement("span", `${certificate.level} · ${certificate.score}% · ${formatDate(certificate.issued_at)}`);
        const button = makeElement("button", "Ver certificado");
        button.type = "button";
        button.addEventListener("click", () => openCertificate(certificate));
        item.append(details, button);
        certificateList.append(item);
      });
    }

    const attemptList = $("attemptList");
    attemptList.replaceChildren();
    if (!attempts.length) {
      attemptList.append(makeElement("li", "Seus resultados aparecerão aqui depois do primeiro teste.", "hint"));
    } else {
      attempts.slice(0, 10).forEach(attempt => {
        const result = attempt.passed ? "Aprovado" : "Continue praticando";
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
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("pt-BR");
  };

  const createCertificateContent = (container, certificate) => {
    container.replaceChildren();
    container.append(makeElement("p", "INGLÊS NO DIA A DIA", "eyebrow"));
    container.append(makeElement("h2", "Certificado de marco de aprendizagem"));
    container.append(makeElement("p", "Concedido a"));
    container.append(makeElement("p", currentDisplayName, "certificate-name"));
    container.append(makeElement(
      "p",
      `por concluir a avaliação de inglês nível ${certificate.level} — ${levelNames[certificate.level] || ""}, com ${certificate.score}% de aproveitamento.`
    ));
    container.append(makeElement("p", `Emitido em ${formatDate(certificate.issued_at)} · Código ${certificate.certificate_code}`, "certificate-code"));
    container.append(makeElement(
      "p",
      "Certificado interno, não acreditado. Avalia vocabulário, gramática e leitura em um teste curto; não equivale a uma certificação oficial do CEFR nem comprova todas as habilidades do idioma.",
      "hint"
    ));
  };

  const openCertificate = certificate => {
    createCertificateContent($("certificatePreview"), certificate);
    createCertificateContent($("certificatePrint"), certificate);
    certificateDialog.showModal();
  };

  const updateAnswerProgress = () => {
    if (!activeTest) return;
    const answered = activeTest.questions.filter(question =>
      document.querySelector(`input[name="answer-${question.id}"]:checked`)
    ).length;
    $("assessmentProgress").textContent = `${answered}/${activeTest.questions.length} respondidas`;
    submitAssessment.disabled = assessmentBusy || answered !== activeTest.questions.length;
  };

  const renderTest = test => {
    activeTest = test;
    assessmentQuestions.replaceChildren();
    assessmentQuestions.hidden = false;
    assessmentResult.hidden = true;
    assessmentResult.replaceChildren();
    assessmentStatus.textContent = "Sem cronômetro; esta sessão expira após 60 minutos. Responda às 10 perguntas. Você precisa de 80% para receber o certificado.";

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
        input.addEventListener("change", updateAnswerProgress);
        label.append(input, makeElement("span", option));
        fieldset.append(label);
      });
      assessmentQuestions.append(fieldset);
    });

    $("assessmentHeading").textContent = `Teste ${test.level} · ${levelNames[test.level]}`;
    $("submitAssessment").textContent = "Enviar respostas";
    $("submitAssessment").disabled = true;
    assessmentPanel.hidden = false;
    updateAnswerProgress();
    assessmentPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const startTest = async level => {
    if (!assessmentReady || assessmentBusy) return;
    assessmentBusy = true;
    document.querySelectorAll(".startTest").forEach(button => { button.disabled = true; });
    $("learningStatus").textContent = "Preparando seu teste…";
    try {
      const test = await callAssessment({ action: "start", level });
      if (!Array.isArray(test.questions) || test.questions.length !== 10 || !test.testToken) {
        throw new Error("Invalid assessment response.");
      }
      $("learningStatus").textContent = "";
      renderTest(test);
    } catch (error) {
      $("learningStatus").textContent = assessmentErrorMessage(error);
    } finally {
      assessmentBusy = false;
      document.querySelectorAll(".startTest").forEach(button => {
        button.disabled = !assessmentReady;
      });
    }
  };

  const submitTest = async () => {
    if (!activeTest || assessmentBusy) return;
    const answers = activeTest.questions.map(question => {
      const selected = document.querySelector(`input[name="answer-${question.id}"]:checked`);
      return selected ? { questionId: question.id, choiceIndex: Number(selected.value) } : null;
    });
    if (answers.some(answer => !answer)) {
      assessmentStatus.textContent = "Responda às 10 questões antes de enviar.";
      return;
    }

    assessmentBusy = true;
    submitAssessment.disabled = true;
    document.querySelectorAll("#assessmentQuestions input").forEach(input => { input.disabled = true; });
    assessmentStatus.textContent = "Corrigindo seu teste…";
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
        setAccountMessage("Seu resultado foi salvo, mas não foi possível atualizar o resumo agora.");
      }
    } catch (error) {
      assessmentStatus.textContent = assessmentErrorMessage(error);
      document.querySelectorAll("#assessmentQuestions input").forEach(input => { input.disabled = false; });
      updateAnswerProgress();
    } finally {
      assessmentBusy = false;
      if (activeTest) updateAnswerProgress();
      else submitAssessment.disabled = true;
    }
  };

  const showTestResult = result => {
    const attempt = result.attempt;
    if (!attempt) throw new Error("Assessment response has no attempt.");
    assessmentQuestions.hidden = true;
    assessmentResult.replaceChildren();
    assessmentResult.hidden = false;
    assessmentStatus.textContent = "";
    assessmentResult.append(makeElement("h3", attempt.passed ? "Parabéns, você passou!" : "Bom esforço — continue praticando!"));
    assessmentResult.append(makeElement(
      "p",
      `Você acertou ${attempt.correct_count} de ${attempt.question_count} questões (${attempt.score}%). A nota necessária é ${result.passMark}%.`
    ));

    if (Array.isArray(result.review)) {
      const details = makeElement("details", null, "answer-review");
      details.append(makeElement("summary", "Revisar respostas"));
      result.review.forEach((item, index) => {
        const reviewItem = makeElement("div", null, "answer-review-item");
        reviewItem.append(makeElement("strong", `${index + 1}. ${item.question}`));
        if (item.correct) {
          reviewItem.append(makeElement("p", `Correta: ${item.options[item.correctChoice]}`));
        } else {
          reviewItem.append(makeElement("p", `Sua resposta: ${item.options[item.selectedChoice]}`));
          reviewItem.append(makeElement("p", `Resposta correta: ${item.options[item.correctChoice]}`));
        }
        details.append(reviewItem);
      });
      assessmentResult.append(details);
    }

    if (result.certificate) {
      const certificateButton = makeElement("button", "Ver e imprimir meu certificado");
      certificateButton.type = "button";
      certificateButton.addEventListener("click", () => openCertificate(result.certificate));
      assessmentResult.append(certificateButton);
    } else {
      assessmentResult.append(makeElement("p", "Você pode tentar novamente quando quiser. Cada tentativa ajuda a acompanhar seu progresso.", "hint"));
    }
    activeTest = null;
    $("assessmentProgress").textContent = `${attempt.question_count}/${attempt.question_count} concluídas`;
    submitAssessment.disabled = true;
  };

  const refreshProgress = async () => {
    if (!currentSession || !assessmentReady) return;
    const progress = await callAssessment({ action: "list" });
    renderProgress(progress);
  };

  const openAuth = mode => {
    setAuthMode(mode);
    authDialog.showModal();
    if (mode === "signin") authEmail.focus();
    else if (mode === "signup") displayName.focus();
    else authPassword.focus();
  };

  if (!supabaseReady) {
    setAccountMessage("Configure o projeto Supabase para habilitar contas. Veja o guia de implantação.");
    $("openSignup").disabled = true;
    $("openSignin").disabled = true;
    document.querySelectorAll(".startTest").forEach(button => { button.disabled = true; });
  } else if (!window.supabase || typeof window.supabase.createClient !== "function") {
    setAccountMessage("Não foi possível carregar o sistema de contas. Verifique sua conexão e tente atualizar a página.");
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
      button.disabled = !assessmentReady;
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

    $("signOut").addEventListener("click", async () => {
      $("signOut").disabled = true;
      try {
        const response = await supabaseClient.auth.signOut();
        if (response.error) setAccountMessage("Não foi possível sair da conta. Tente novamente.");
        else setAccountMessage("Você saiu da sua conta.");
      } catch (error) {
        setAccountMessage("Não foi possível sair da conta. Verifique sua conexão e tente novamente.");
      } finally {
        $("signOut").disabled = false;
      }
    });

    authForm.addEventListener("submit", async event => {
      event.preventDefault();
      $("authSubmit").disabled = true;
      setAuthMessage(authMode === "signup" ? "Criando sua conta…" : "Entrando…");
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
              emailRedirectTo: window.location.href
            }
          });
          if (response.error) throw response.error;
          if (response.data.session) {
            authDialog.close();
            setAuthMessage("");
          } else {
            setAuthMessage("Conta criada. Confira seu email para confirmar o cadastro e depois entre.");
          }
        } else {
          if (authMode === "update_password") {
            if (authPassword.value !== authPasswordConfirm.value) {
              setAuthMessage("As senhas não coincidem.");
              return;
            }
            const response = await supabaseClient.auth.updateUser({ password: authPassword.value });
            if (response.error) throw response.error;
            authDialog.close();
            setAccountMessage("Sua senha foi atualizada.");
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
        setAuthMessage("Não foi possível concluir. Confira email e senha e tente novamente.");
      } finally {
        $("authSubmit").disabled = false;
      }
    });

    $("resetPassword").addEventListener("click", async () => {
      if (!authEmail.value.trim()) {
        setAuthMessage("Digite seu email para receber o link de redefinição.");
        authEmail.focus();
        return;
      }
      $("resetPassword").disabled = true;
      try {
        const response = await supabaseClient.auth.resetPasswordForEmail(authEmail.value.trim(), {
          redirectTo: window.location.href
        });
        setAuthMessage(response.error
          ? "Não foi possível enviar o email. Confira o endereço e tente novamente."
          : "Se o email estiver cadastrado, você receberá um link para redefinir a senha.");
      } catch (error) {
        setAuthMessage("Não foi possível enviar o email. Verifique sua conexão e tente novamente.");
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
          certificates: progress.certificates
        };
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "meus-dados-ingles-no-dia-a-dia.json";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setAccountMessage("Seu arquivo de dados foi baixado.");
      } catch (error) {
        setAccountMessage("Não foi possível baixar seus dados agora.");
      } finally {
        $("exportData").disabled = false;
      }
    });

    $("deleteAccount").addEventListener("click", async () => {
      if (!window.confirm("Excluir sua conta apagará seu perfil, resultados e certificados. Esta ação não pode ser desfeita. Deseja continuar?")) return;
      $("deleteAccount").disabled = true;
      try {
        await callAssessment({ action: "delete_account" });
        await supabaseClient.auth.signOut({ scope: "local" });
        setAccountMessage("Sua conta e seus dados foram excluídos.");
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
          setAccountMessage("Não foi possível carregar seu progresso. Atualize a página ou tente novamente.");
        });
      }, 0);
    });

    getSession().catch(error => {
      console.error("Could not initialize learner account.");
      setAccountMessage("Não foi possível carregar sua conta. Atualize a página ou tente novamente.");
    });
  }
})();

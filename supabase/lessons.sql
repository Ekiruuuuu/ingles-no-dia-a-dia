-- Lessons for each level. Safe to re-run: existing lessons are updated in place,
-- so learners' completed lessons are kept.
insert into public.lessons (level, position, title_pt, title_en, body_pt, body_en) values
('A1', 1, $$O verbo to be$$, $$The verb to be$$,
$$Use am com I, is com he, she e it, e are com you, we e they.

Exemplos: I am from Brazil. (Eu sou do Brasil.) She is a student. (Ela é estudante.) We are at home now. (Estamos em casa agora.)

Para fazer uma pergunta, troque a ordem: Are you ready? (Você está pronto?)$$,
$$Use am with I, is with he, she and it, and are with you, we and they.

Examples: I am from Brazil. She is a student. We are at home now.

To ask a question, swap the subject and the verb: Are you ready?$$),

('A1', 2, $$Presente simples: he, she, it$$, $$Simple present: he, she, it$$,
$$Com I, you, we e they, use o verbo puro: I drink, they work.

Com he, she e it, acrescente -s: he drinks, she works.

Exemplos: They drink coffee every morning. (Eles tomam café todas as manhãs.) My sister works in a bank. (Minha irmã trabalha em um banco.)$$,
$$With I, you, we and they, use the base verb: I drink, they work.

With he, she and it, add -s: he drinks, she works.

Examples: They drink coffee every morning. My sister works in a bank.$$),

('A1', 3, $$Perguntas com do e does$$, $$Questions with do and does$$,
$$Para perguntas no presente simples, use do com I, you, we e they, e does com he, she e it. Depois de does, o verbo volta à forma pura.

Exemplos: Do you live here? (Você mora aqui?) Does she speak English? (Ela fala inglês?)$$,
$$For present simple questions, use do with I, you, we and they, and does with he, she and it. After does, the verb goes back to its base form.

Examples: Do you live here? Does she speak English?$$),

('A1', 4, $$Artigos a, an e the$$, $$Articles a, an and the$$,
$$Use a antes de som de consoante e an antes de som de vogal.

This is a book. (Este é um livro.) This is an apple. (Esta é uma maçã.)

Use the quando a coisa é específica e as duas pessoas sabem de qual se trata: Close the door, please. (Feche a porta, por favor.)$$,
$$Use a before consonant sounds and an before vowel sounds.

This is a book. This is an apple.

Use the when the thing is specific and both people know which one: Close the door, please.$$),

('A1', 5, $$Rotina diária e horas$$, $$Daily routines and times$$,
$$Para rotinas, use o presente simples com palavras como every day, usually e always.

I get up at seven every day. (Eu acordo às sete todos os dias.)

Para horas, use at: We have lunch at noon. (Almoçamos ao meio-dia.) The movie starts at eight. (O filme começa às oito.)$$,
$$For routines, use the present simple with words like every day, usually and always.

I get up at seven every day.

For times, use at: We have lunch at noon. The movie starts at eight.$$),

('A2', 1, $$Passado simples$$, $$Past simple$$,
$$Para ações concluídas no passado, use o verbo no passado. Verbos regulares ganham -ed: walk → walked. Verbos irregulares mudam: go → went, see → saw.

Exemplos: Yesterday I visited my grandmother. (Ontem eu visitei minha avó.) We went to the beach last summer. (Fomos à praia no verão passado.)$$,
$$For completed actions in the past, use the past tense. Regular verbs add -ed: walk → walked. Irregular verbs change: go → went, see → saw.

Examples: Yesterday I visited my grandmother. We went to the beach last summer.$$),

('A2', 2, $$Presente contínuo$$, $$Present continuous$$,
$$Para ações acontecendo agora, use am, is ou are + verbo com -ing: The children are playing. (As crianças estão brincando.) I am reading a book. (Estou lendo um livro.)

Não use o presente contínuo para hábitos: I play tennis on Sundays. (Eu jogo tênis aos domingos.)$$,
$$For actions happening now, use am, is or are plus the -ing form: The children are playing. I am reading a book.

Don't use the present continuous for habits: I play tennis on Sundays.$$),

('A2', 3, $$Comparativos$$, $$Comparatives$$,
$$Para comparar duas coisas, use o adjetivo com -er (ou more, antes de adjetivos longos) e than depois dele: A train is faster than a bicycle. (Um trem é mais rápido que uma bicicleta.) This restaurant is better than the one near my office. (Este restaurante é melhor que o perto do meu escritório.)$$,
$$To compare two things, use the adjective with -er (or more before long adjectives) and then than: A train is faster than a bicycle. This restaurant is better than the one near my office.$$),

('A2', 4, $$Much e many$$, $$Much and many$$,
$$Use many com nomes contáveis no plural: many oranges (muitas laranjas). Use much com nomes incontáveis: much milk (muito leite).

Esses termos são muito comuns em frases negativas e perguntas: There isn't much milk. (Não há muito leite.) How many oranges do we need? (Quantas laranjas precisamos?)$$,
$$Use many with countable plural nouns: many oranges. Use much with uncountable nouns: much milk.

They are very common in negatives and questions: There isn't much milk. How many oranges do we need?$$),

('A2', 5, $$Going to e should$$, $$Going to and should$$,
$$Use be going to para planos já decididos: We are going to watch a movie tonight. (Vamos assistir a um filme hoje à noite.)

Use should para dar conselhos: You should wear a seat belt. (Você deveria usar cinto de segurança.)$$,
$$Use be going to for plans already decided: We are going to watch a movie tonight.

Use should to give advice: You should wear a seat belt.$$),

('B1', 1, $$Present perfect com since e for$$, $$Present perfect with since and for$$,
$$Use have ou has + particípio para ações que começaram no passado e ainda têm efeito agora. Use since com um ponto no tempo (since 2020) e for com uma duração (for three years).

I have lived here for three years. (Moro aqui há três anos.) She has worked here since 2020. (Ela trabalha aqui desde 2020.)$$,
$$Use have or has plus the past participle for actions that started in the past and still matter now. Use since with a point in time (since 2020) and for with a period (for three years).

I have lived here for three years. She has worked here since 2020.$$),

('B1', 2, $$Passado contínuo com while$$, $$Past continuous with while$$,
$$Use was ou were + verbo com -ing para uma ação em andamento no passado. A ação mais longa fica no passado contínuo; a ação que a interrompe fica no passado simples.

The meeting started while we were driving to the office. (A reunião começou enquanto dirigíamos para o escritório.) I was cooking when the phone rang. (Eu estava cozinhando quando o telefone tocou.)$$,
$$Use was or were plus the -ing form for an action in progress in the past. The longer action uses the past continuous; the action that interrupts it uses the past simple.

The meeting started while we were driving to the office. I was cooking when the phone rang.$$),

('B1', 3, $$Segundo condicional$$, $$Second conditional$$,
$$Para situações imaginárias ou improváveis no presente ou no futuro, use if + passado simples e would + verbo: If I had more free time, I would learn another language. (Se eu tivesse mais tempo livre, aprenderia outro idioma.)

Não use would depois de if.$$,
$$For imaginary or unlikely situations in the present or future, use if plus the past simple and would plus the base verb: If I had more free time, I would learn another language.

Don't use would after if.$$),

('B1', 4, $$Gerúndio e infinitivo$$, $$Gerunds and infinitives$$,
$$Depois de algumas expressões, use o verbo com -ing: suggest taking (sugerir pegar), look forward to hearing (esperar ouvir). Depois de outras, use to + verbo: I want to learn English. (Quero aprender inglês.)

Depois de look forward to, o verbo sempre vai no -ing.$$,
$$After some expressions, use the -ing form: suggest taking, look forward to hearing. After others, use to plus the base verb: I want to learn English.

After look forward to, the verb is always in the -ing form.$$),

('B1', 5, $$Orações relativas$$, $$Relative clauses$$,
$$Use who para pessoas, which para coisas e whose para posse: The woman who called you is my aunt. (A mulher que ligou para você é minha tia.) The book, which was written in 1990, is still popular. (O livro, escrito em 1990, continua popular.) I met a student whose father is a doctor. (Conheci uma estudante cujo pai é médico.)$$,
$$Use who for people, which for things and whose for possession: The woman who called you is my aunt. The book, which was written in 1990, is still popular. I met a student whose father is a doctor.$$),

('B2', 1, $$Futuro perfeito$$, $$Future perfect$$,
$$Use will have + particípio para algo que estará concluído em um momento futuro: By next June, she will have lived in São Paulo for ten years. (Até junho que vem, ela terá morado em São Paulo por dez anos.)

Use by para o prazo e for para a duração.$$,
$$Use will have plus the past participle for something that will be finished by a future time: By next June, she will have lived in São Paulo for ten years.

Use by for the deadline and for for the length of time.$$),

('B2', 2, $$Terceiro condicional$$, $$Third conditional$$,
$$Para falar de situações passadas que não aconteceram, use if + had + particípio e would have + particípio: Had I known about the delay, I would have left earlier. (Se eu tivesse sabido do atraso, teria saído mais cedo.)$$,
$$To talk about past situations that did not happen, use if plus had and the past participle, and would have plus the past participle: Had I known about the delay, I would have left earlier.$$),

('B2', 3, $$Estruturas com to: expected to e advised to$$, $$Structures with to: expected to and advised to$$,
$$Depois de alguns verbos e expressões, use to + verbo: The new policy is expected to reduce costs. (Espera-se que a nova política reduza os custos.) We were advised to review the offer. (Fomos aconselhados a revisar a oferta.)$$,
$$After some verbs and expressions, use to plus the base verb: The new policy is expected to reduce costs. We were advised to review the offer.$$),

('B2', 4, $$Used to e be used to$$, $$Used to and be used to$$,
$$Used to + verbo fala de hábitos do passado: I used to walk to work. (Eu costumava ir a pé para o trabalho.)

Be used to + -ing fala de algo familiar: I am not used to getting up so early. (Não estou acostumado a acordar tão cedo.)$$,
$$Used to plus the base verb describes past habits: I used to walk to work.

Be used to plus the -ing form describes something familiar: I am not used to getting up so early.$$),

('B2', 5, $$Conectores de contraste$$, $$Contrast linking words$$,
$$Although, though e even though são seguidos de oração completa. Despite e in spite of são seguidos de nome ou de verbo com -ing.

Although the team met its target, it postponed the launch. (Embora a equipe tenha atingido a meta, adiou o lançamento.)

Despite having a late start, the team finished on time. (Apesar de ter começado tarde, a equipe terminou no prazo.)$$,
$$Although, though and even though are followed by a full clause. Despite and in spite of are followed by a noun or an -ing form.

Although the team met its target, it postponed the launch.

Despite having a late start, the team finished on time.$$),

('C1', 1, $$Inversão depois de advérbios negativos$$, $$Inversion after negative adverbs$$,
$$Depois de expressões como not until, rarely, little e never, o auxiliar vem antes do sujeito: Not until the final chapter did we understand the motive. (Só no capítulo final entendemos o motivo.) Rarely have we seen such a thoughtful analysis. (Raramente vemos uma análise tão cuidadosa.)$$,
$$After expressions like not until, rarely, little and never, the auxiliary comes before the subject: Not until the final chapter did we understand the motive. Rarely have we seen such a thoughtful analysis.$$),

('C1', 2, $$Condicionais formais: were it not for e had$$, $$Formal conditionals: were it not for and had$$,
$$Were it not for é uma forma formal de if it weren't for: Were it not for their support, we could not have completed the launch on time. (Se não fosse pelo apoio deles, não teríamos concluído o lançamento no prazo.)

Em textos formais, had também pode substituir if: Had I known about the delay, I would have left earlier.$$,
$$Were it not for is a formal way of saying if it weren't for: Were it not for their support, we could not have completed the launch on time.

In formal writing, had can also replace if: Had I known about the delay, I would have left earlier.$$),

('C1', 3, $$Preposições fixas em colocações$$, $$Fixed prepositions in collocations$$,
$$Muitas palavras pedem preposições fixas: contingent on (condicionado a), met with (recebido com), reluctant to (relutante em).

The proposal is contingent on board approval. (A proposta depende da aprovação do conselho.) The decision was met with criticism. (A decisão foi recebida com críticas.)$$,
$$Many words take fixed prepositions: contingent on, met with, reluctant to.

The proposal is contingent on board approval. The decision was met with criticism.$$),

('C1', 4, $$Vocabulário formal e atenuação$$, $$Formal vocabulary and hedging$$,
$$Em textos acadêmicos e profissionais, use verbos e adjetivos precisos e suavize afirmações fortes: The evidence lends credence to the claim. (A evidência dá credibilidade à afirmação.) Her conclusions are broadly consistent with previous research. (Suas conclusões são amplamente consistentes com pesquisas anteriores.)$$,
$$In academic and professional writing, use precise verbs and adjectives, and soften strong claims: The evidence lends credence to the claim. Her conclusions are broadly consistent with previous research.$$),

('C1', 5, $$Ler nas entrelinhas$$, $$Reading between the lines$$,
$$Em textos formais, a informação importante costuma estar implícita. Procure palavras que mostram condição ou ressalva, como subject to, although ou unless.

Exemplo: The proposal was approved in principle, subject to a review of its environmental impact. (A proposta foi aprovada em princípio, sujeita a uma revisão do impacto ambiental.) Isso significa que a revisão ainda é necessária antes da aprovação final.$$,
$$In formal texts, the important information is often implied. Look for words that show a condition or a reservation, such as subject to, although or unless.

Example: The proposal was approved in principle, subject to a review of its environmental impact. This means the review is still needed before final approval.$$)

on conflict (level, position) do update
set title_pt = excluded.title_pt,
    title_en = excluded.title_en,
    body_pt = excluded.body_pt,
    body_en = excluded.body_en,
    active = true;

# Kairos references

This bibliography covers the evidence cards and technical interfaces used by Kairos. It describes the research behind planning advice and the choices made in the implementation.

## Research and design

The numbers match the [local evidence cards](../src/advisor/evidence.json). The advisor retrieves up to three cards by diagnostic. The local model can select from those cards. The scheduler calculates times independently. Card 20 documents the offline design principle.

**Verification scope.** Bibliographic records and available abstracts, publisher descriptions or papers were checked against Crossref, PubMed, publishers and author copies. The links identify the source of each card. Verification covers the sources and their relevance. It does not establish that a particular product choice improves outcomes. The date below is the reference review date.

| ID | Source and venue | Kairos use | Status |
| --- | --- | --- | --- |
| 1 | Buehler, Griffin & Ross (1994). [Exploring the planning fallacy: Why people underestimate their task completion times](https://doi.org/10.1037/0022-3514.67.3.366). Journal of Personality and Social Psychology. | Compare estimated and actual time. | VERIFIED · 2027-01-01 |
| 2 | Lovallo & Kahneman (2003). [Delusions of success: How optimism undermines executives’ decisions](https://store.hbr.org/product/delusions-of-success-how-optimism-undermines-executives-decisions/R0307D). Harvard Business Review. | Use similar past tasks as a reference. | VERIFIED · 2027-01-01 |
| 3 | Mark, Gudith & Klocke (2008). [The cost of interrupted work: More speed and stress](https://doi.org/10.1145/1357054.1357072). CHI 2008. | Explain the interruption reserve. | VERIFIED · 2027-01-01 |
| 4 | Kahneman & Tversky (1979). [Prospect theory: An analysis of decision under risk](https://doi.org/10.2307/1914185). Econometrica. | Show the effect of a missed deadline. | VERIFIED · 2027-01-01 |
| 5 | Simon (1955). [A behavioral model of rational choice](https://doi.org/10.2307/1884852). Quarterly Journal of Economics. | Explain why a feasible plan may leave tasks unscheduled. | VERIFIED · 2027-01-01 |
| 6 | Keeney & Raiffa (1976). [Decisions with multiple objectives: Preferences and value trade-offs](https://doi.org/10.1017/CBO9781139174084). Wiley, later Cambridge University Press. | Make time constraints visible. | VERIFIED · 2027-01-01 |
| 7 | Schoemaker (1995). [Scenario planning: A tool for strategic thinking](https://sloanreview.mit.edu/article/scenario-planning-a-tool-for-strategic-thinking/). MIT Sloan Management Review. | Compare planning modes. | VERIFIED · 2027-01-01 |
| 8 | Van Dongen et al. (2003). [The cumulative cost of additional wakefulness: Dose-response effects on neurobehavioral functions and sleep physiology from chronic sleep restriction and total sleep deprivation](https://pubmed.ncbi.nlm.nih.gov/12683469/). Sleep. | Warn about protected time. | VERIFIED · 2027-01-01 |
| 9 | Watson et al. (2015). [Recommended amount of sleep for a healthy adult: A joint consensus statement of the American Academy of Sleep Medicine and Sleep Research Society](https://pubmed.ncbi.nlm.nih.gov/26039963/). Sleep. | Keep sleep guidance general. | VERIFIED · 2027-01-01 |
| 10 | Sonnentag & Fritz (2007). [The Recovery Experience Questionnaire: Development and validation of a measure for assessing recuperation and unwinding from work](https://pubmed.ncbi.nlm.nih.gov/17638488/). Journal of Occupational Health Psychology. | Explain recovery blocks. | VERIFIED · 2027-01-01 |
| 11 | Bakker & Demerouti (2007). [The Job Demands–Resources model: State of the art](https://doi.org/10.1108/02683940710733115). Journal of Managerial Psychology. | Discuss available resources alongside workload. | VERIFIED · 2027-01-01 |
| 12 | Maslach & Leiter (2016). [Understanding the burnout experience: Recent research and its implications for psychiatry](https://pubmed.ncbi.nlm.nih.gov/27265691/). World Psychiatry. | Use neutral overload warnings. | VERIFIED · 2027-01-01 |
| 13 | Stutzer & Frey (2008). [Stress that doesn’t pay: The commuting paradox](https://doi.org/10.1111/j.1467-9442.2008.00542.x). Scandinavian Journal of Economics. | Consider travel when choosing work hours. | VERIFIED · 2027-01-01 |
| 14 | Kahneman et al. (2004). [A survey method for characterizing daily life experience: The day reconstruction method](https://doi.org/10.1126/science.1103572). Science. | Review daily time records. | VERIFIED · 2027-01-01 |
| 15 | Kahneman & Deaton (2010). [High income improves evaluation of life but not emotional well-being](https://pubmed.ncbi.nlm.nih.gov/20823223/). PNAS. | Keep income separate from priority. | VERIFIED · 2027-01-01 |
| 16 | Deci & Ryan (2000). [The “what” and “why” of goal pursuits: Human needs and the self-determination of behavior](https://doi.org/10.1207/S15327965PLI1104_01). Psychological Inquiry. | Keep the user in control of the draft. | VERIFIED · 2027-01-01 |
| 17 | Locke & Latham (2002). [Building a practically useful theory of goal setting and task motivation: A 35-year odyssey](https://pubmed.ncbi.nlm.nih.gov/12237980/). American Psychologist. | Review goals and deadlines. | VERIFIED · 2027-01-01 |
| 18 | Gollwitzer (1999). [Implementation intentions: Strong effects of simple plans](https://doi.org/10.1037/0003-066X.54.7.493). American Psychologist. | Consider a contingency when appointments overlap. | VERIFIED · 2027-01-01 |
| 19 | Lally et al. (2010). [How are habits formed: Modelling habit formation in the real world](https://doi.org/10.1002/ejsp.674). European Journal of Social Psychology. | Avoid punitive language after a missed task. | VERIFIED · 2027-01-01 |
| 20 | Kleppmann et al. (2019). [Local-first software: You own your data, in spite of the cloud](https://doi.org/10.1145/3359591.3359737). Onward! 2019. | Keep planning functional offline. | VERIFIED · 2027-01-01 |

The income finding in card 15 has an important qualification. A later analysis found that the pattern varies with the group being studied. Kairos uses no income threshold. [Killingsworth, Kahneman & Mellers (2023)](https://pubmed.ncbi.nlm.nih.gov/36857342/)

## Technical references

These interfaces can change. Recheck them before each release. Accessed 2027-01-01.

| Reference | Implementation decision |
| --- | --- |
| [Super Productivity plugin development](https://github.com/super-productivity/super-productivity/blob/master/docs/plugin-development.md) | Package a host entry point and a self-contained iframe. Use the plugin API for task reads and confirmed updates. |
| [Managing plugins](https://super-productivity.com/docs/how-to/manage-plugins/) | Install the ZIP on each device and review the permission prompt. |
| [Temporal ZonedDateTime](https://tc39.es/proposal-temporal/docs/zoneddatetime.html) | Use calendar days and explicit time zones for daily windows and clock changes. |
| [Vite production builds](https://vite.dev/guide/build.html) | Bundle the view and host entry point for packaging. |
| [llama.cpp server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) and [Ollama chat](https://docs.ollama.com/api/chat) | Support optional local inference with a deterministic fallback. |
| [Qwen3.5 0.8B GGUF](https://huggingface.co/ggml-org/Qwen3.5-0.8B-GGUF) | Lightweight model used to test the standalone adapter. |
| [Bootswatch Vapor](https://bootswatch.com/vapor/) | Website theme, served with local fonts. |

## Limits and open questions

- The four-hour focus limit, 25% reserve and 15-minute recovery block are configurable planning choices. The sources do not establish those values as universal thresholds.
- Historical estimates depend on the quality and relevance of completed tasks. The project-level multiplier and its bounds are implementation choices.
- A calendar alone cannot establish sleep quality, fatigue or burnout. Advice describes schedule conflicts and possible trade-offs.
- The first-fit scheduler can miss a feasible arrangement when an earlier block uses a needed slot. The planner has no demonstrated effect on productivity or well-being.
- The optional model can make poor duration suggestions. A suggestion changes the draft only when you accept it.

# Persistence: The Stuck Lock

A short lock puzzle that cannot be solved. We time how long you keep trying before you quit, then tell you the truth right away.

## The game

You see a lock with pins you can click and move. A quit button stays on screen the whole time, in the same place and size. After 30 seconds the game ends on its own. Before you start, a notice says: "Some challenges are very hard or impossible. Quit any time; there is no penalty." When it ends, we tell you at once that it was impossible, that everyone gets the same lock, and that quitting early or late says nothing about your ability. It is the last of the four games.

## The task it is based on

Researchers have long used impossible tasks to time how long people keep trying. The best-known version is Baumeister et al. (1998). Participants traced geometric figures that were secretly unsolvable. They were told they could take as much time and as many trials as they wanted, and they could ring a bell to quit. A 30-minute cap was set in advance. People who had just eaten radishes (while resisting chocolate) quit after 8.35 minutes on average. The chocolate group quit after 18.90 minutes and the no-food group after 20.86 minutes (Baumeister et al., 1998).

Other versions exist. Mirror tracing persistence is one (Brandon et al., 2003). Määttänen et al. (2021) used six tasks in 54 people, including an impossible anagram task. The closest published relative to our game is the 5-minute Mirror Tracing Frustration Task (MTFT; Meindl et al., 2019), where people split their time between a hard tracing task and games or videos.

### How this compares with published studies

Only loosely. In Baumeister et al. (1998), the no-food group kept trying for about 21 minutes on average. Our lock stops at 30 seconds, so nobody can show that kind of staying power, and we do not compare your time with those averages. Their setup also differs from ours in every main way: a lab with an experimenter in the room, sessions of many minutes, and tracing puzzles instead of a web lock. We give their numbers only to show what the research looks like, not as a benchmark for you.

## What the research says

- **Behavior and self-report barely overlap.** In four samples, self-report measures of distress intolerance correlated highly with each other, as did behavioral measures, but the two groups were not significantly associated (McHugh et al., 2011). In 306 veterans, the shared variance between a behavioral and a self-report measure was r^2 = .01 to .03 (Brown et al., 2018). Across 282 samples, different self-control measures agreed only moderately (r = .27, random effects; Duckworth & Kern, 2011).
- **Grit and conscientiousness.** A meta-analysis of 88 samples (66,807 people) found grit is only moderately correlated with performance and retention, and very strongly correlated with conscientiousness (Credé et al., 2017). We have not tested how a quit time relates to grit scores.
- **Quit time mixes several things.** Distress tolerance "is not a unidimensional construct" and depends on emotion and context (Brown et al., 2018). Määttänen et al. (2021) found two perseverance factors, and the impossible anagram task fit the shared pattern less well than the other tasks.
- **Small real-world links.** MTFT scores predicted grades, test scores and progress toward a college degree, with rs from .10 to .24, over and above IQ, self-control and grit (Meindl et al., 2019). A mirror-tracing task given to 144 smokers predicted abstinence over 12 months (Brandon et al., 2003).

## How reliable is a short version?

Treat the lock as a 30-second snapshot. We do not know how stable it is. We found no published test-retest figure for a short impossible-puzzle task. That is a gap in our search, not proof none exists.

- Validated tasks run for minutes. A 30-second lock is far shorter than anything we found tested.
- Self-report surveys of self-regulation have high test-retest reliability. Behavioral task scores mostly do not (Enkavi et al., 2019).
- The closest number we have is for breath holding, a physical task, not a frustration task: test-retest r = 0.67 over one year in 34 people (Sütterlin et al., 2013).
- Everyone who reaches the cap gets the same score. That removes variance and tends to lower reliability. This is our reasoning, not a finding from a source.

Play it twice on different days and you may well get different times. That is normal for a task this short.

## Say vs Play: what a gap means for this trait

You rate yourself on a statement like "I keep going when things are frustrating." The lock gives a quit time. A gap is the normal case. Self-report and behavior overlap very little, even for validated measures (McHugh et al., 2011; Brown et al., 2018). So a gap does not mean you misjudged yourself or are hiding anything. Quit time is also affected by mood, boredom, and whether the effort seemed worth it. Stopping on a task that cannot be won can be a sensible choice, not a lack of effort. We show the gap as "your self-rating and your play differed" and say these two kinds of measure usually agree only weakly.

## What this game adds to your portrait

Our design choice (not from the literature).

Your lock time sets the motion of your portrait. A longer stay gives slower, steadier movement that lasts longer. A quicker exit gives brisker movement. Both are just different styles of motion, and neither is better. Walking away from a lock that cannot be opened is a reasonable thing to do, and the portrait does not treat it as a weakness. We link time to motion only to give the portrait a shape. We have no evidence that the link says anything about you.

## How we score it

Everything in this section is our design choice (not from the literature).

```
t        = seconds from first click on the lock to pressing quit
cap      = 30 seconds
score    = min(t, cap) / cap          # 0 to 1
band     = low   if t < 10 s
           mid   if 10 s <= t < 20 s
           high  if t >= 20 s
stayed   = true if t reached cap      # shown as its own label
```

- `t` starts at your first click, so reading time does not count.
- `cap` is 30 seconds, far shorter than the 30 minutes in Baumeister et al. (1998). It keeps the whole session near 90 seconds.
- `band` splits the 30 seconds into thirds. These cut points are a placeholder we chose, not a norm. We show the band, not the raw number.
- "Stayed to the end" is a separate label: a capped score means "at least this long."
- We skip the score if the tab was hidden, input was mostly idle, or you quit within 3 seconds (likely an accident).
- We log tries and idle time before quitting, but they are not scored.
- The lock responds to clicks but never shows a fake progress bar, to avoid false feedback (see Ross et al., 1975). We randomize game order for the first three games and log it.

We have no test-retest data of our own yet, so we do not call the score "reliable."

## Ethics of an unsolvable task

The lock is the only game with a hidden element, so we are strict about it. The APA Ethics Code binds psychologists, not apps. We use it as a guide (American Psychological Association, 2017); the choices below are ours.

- **Justification.** Deception is acceptable only when it has significant scientific, educational or applied value and no effective nondeceptive alternative exists (Standard 8.07a). Telling you the lock is impossible would change what you do.
- **No serious distress.** The code bars deceiving people about research expected to cause physical pain or severe emotional distress (8.07b). The lock lasts at most 30 seconds and you can quit any time.
- **Explain early, allow withdrawal.** Integral deception is explained as early as is feasible, preferably at the end of participation, and people may withdraw their data (8.07c). We reveal the lock right away and offer "delete my data."
- **Debrief.** The code asks for a prompt chance to learn about the research and steps to correct misconceptions (8.08a). In Ross et al. (1975), people given false success or failure feedback kept false beliefs about their ability after a standard "outcome" debrief. A "process" debrief that explained how such beliefs persist generally removed them. We use a process debrief and say plainly that the lock was impossible and that quitting says nothing about ability.
- **Up-front notice.** The "some challenges may be impossible" line is our design choice. It does not say which challenge.

## What we claim and what we do not

We claim:

- Quit time on impossible tasks is a long-used measure of persistence under frustration.
- Behavioral persistence and self-rated persistence often disagree, so Say vs Play gaps are common.
- Longer related tasks have predicted small real-world outcomes (rs of .10 to .24 for the MTFT).
- This is a 30-second game version and it has not been validated.

We do not claim:

- That it measures grit, willpower, conscientiousness, resilience or distress tolerance as a trait. It is one noisy behavior.
- That quitting early is worse or better than staying. Each can be the smart move, depending on the task.
- That it says anything about ADHD, anxiety, depression, addiction or any other condition.
- That it predicts grades or career outcomes, or that your survey answers are wrong.
- That your time can be ranked against other people or against lab averages.
- That willpower is a limited resource, or that an earlier game drained you. Ego depletion failed in two large preregistered replications, with d = 0.04 across 23 labs, 95% CI [-0.07, 0.15] (Hagger et al., 2016), and d = 0.06 across 36 labs, not significant (Vohs et al., 2021). A meta-analysis found very little evidence the effect is real (Carter et al., 2015). The Baumeister et al. (1998) puzzle result belongs to that shaky literature. We only time quitting; we do not test depletion.
- That one 30-second trial shows a stable personality type.

## References

American Psychological Association. (2017). *Ethical principles of psychologists and code of conduct* (Standards 8.07 and 8.08). https://www.apa.org/ethics/code

Baumeister, R. F., Bratslavsky, E., Muraven, M., & Tice, D. M. (1998). Ego depletion: Is the active self a limited resource? *Journal of Personality and Social Psychology, 74*(5), 1252-1265. https://doi.org/10.1037/0022-3514.74.5.1252

Brandon, T. H., Herzog, T. A., Juliano, L. M., Irvin, J. E., Lazev, A. B., & Simmons, V. N. (2003). Pretreatment task persistence predicts smoking cessation outcome. *Journal of Abnormal Psychology, 112*(3), 448-456. https://doi.org/10.1037/0021-843X.112.3.448

Brown, R. C., Overstreet, C., Sheerin, C., Berenz, E., Hawn, S., Pickett, T., McDonald, S., Danielson, C. K., & Amstadter, A. B. (2018). The nomological network of a behavioral distress tolerance task in veterans. *Journal of Traumatic Stress, 31*(6), 876-885. https://doi.org/10.1002/jts.22349

Carter, E. C., Kofler, L. M., Forster, D. E., & McCullough, M. E. (2015). A series of meta-analytic tests of the depletion effect: Self-control does not seem to rely on a limited resource. *Journal of Experimental Psychology: General, 144*(4), 796-815. https://doi.org/10.1037/xge0000083

Credé, M., Tynan, M. C., & Harms, P. D. (2017). Much ado about grit: A meta-analytic synthesis of the grit literature. *Journal of Personality and Social Psychology, 113*(3), 492-511. https://doi.org/10.1037/pspp0000102

Duckworth, A. L., & Kern, M. L. (2011). A meta-analysis of the convergent validity of self-control measures. *Journal of Research in Personality, 45*(3), 259-268. https://doi.org/10.1016/j.jrp.2011.02.004

Enkavi, A. Z., Eisenberg, I. W., Bissett, P. G., Mazza, G. L., MacKinnon, D. P., Marsch, L. A., & Poldrack, R. A. (2019). Large-scale analysis of test-retest reliabilities of self-regulation measures. *Proceedings of the National Academy of Sciences, 116*(12), 5472-5477. https://doi.org/10.1073/pnas.1818430116

Hagger, M. S., Chatzisarantis, N. L. D., Alberts, H., Anggono, C. O., Batailler, C., Birt, A. R., et al. (2016). A multilab preregistered replication of the ego-depletion effect. *Perspectives on Psychological Science, 11*(4), 546-573. https://doi.org/10.1177/1745691616652873

Määttänen, I., Makkonen, E., Jokela, M., Närväinen, J., Väliaho, J., Seppälä, V., Kylmälä, J., & Henttonen, P. (2021). Evidence for a behaviourally measurable perseverance trait in humans. *Behavioral Sciences, 11*(9), 123. https://doi.org/10.3390/bs11090123

McHugh, R. K., Daughters, S. B., Lejuez, C. W., Murray, H. W., Hearon, B. A., Gorka, S. M., & Otto, M. W. (2011). Shared variance among self-report and behavioral measures of distress intolerance. *Cognitive Therapy and Research, 35*(3), 266-275. https://doi.org/10.1007/s10608-010-9295-1

Meindl, P., Yu, A., Galla, B. M., Quirk, A., Haeck, C., Goyer, J. P., Lejuez, C. W., D'Mello, S. K., & Duckworth, A. L. (2019). A brief behavioral measure of frustration tolerance predicts academic achievement immediately and two years later. *Emotion, 19*(6), 1081-1092. https://doi.org/10.1037/emo0000492

Ross, L., Lepper, M. R., & Hubbard, M. (1975). Perseverance in self-perception and social perception: Biased attributional processes in the debriefing paradigm. *Journal of Personality and Social Psychology, 32*(5), 880-892. https://doi.org/10.1037/0022-3514.32.5.880

Sütterlin, S., Schroijen, M., Constantinou, E., Smets, E., Van den Bergh, O., & Van Diest, I. (2013). Breath holding duration as a measure of distress tolerance: Examining its relation to measures of executive control. *Frontiers in Psychology, 4*, 483. https://doi.org/10.3389/fpsyg.2013.00483

Vohs, K. D., Schmeichel, B. J., Lohmann, S., Gronau, Q. F., Finley, A. J., Ainsworth, S. E., et al. (2021). A multisite preregistered paradigmatic test of the ego-depletion effect. *Psychological Science, 32*(10), 1566-1581. https://doi.org/10.1177/0956797621989733

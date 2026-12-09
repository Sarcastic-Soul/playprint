# Impulse control: Bomb Squad

Bomb Squad is a 20-second Go/No-Go game. It records how often you tap a bomb when you should hold back, and how fast you tap fruit. It is a snapshot of one narrow skill.

## The game

Fruit and bombs appear one at a time. Tap anywhere for fruit. Never tap a bomb. There is one round of 26 items: 18 fruit and 8 bombs (about 30% bombs). The order is a fixed shuffled list, the same for every player. The pace starts at 900 ms per item and speeds up to 650 ms, so the round lasts about 20 seconds. The result page shows your self-rating next to your play. Pace, bomb share and round length are our design choices.

## The task it is based on

The Go/No-Go task asks people to respond fast to one kind of stimulus (go) and hold back on another (no-go). It is used to study response inhibition, the ability to stop a motor response that is ready to go (Wessel, 2018). It is often called an "action restraint" task. The stop-signal task, where the stop cue comes after the go cue, is the related "action cancellation" task (Schachar et al., 2007). Bomb Squad has no stop-signal delay, so it cannot give a stop-signal reaction time (SSRT).

## What the research says

**Pace and bomb share matter.** In an EEG study, only fast-paced go/no-go versions with rare no-go trials reliably produced a ready-to-tap state. Inhibition-related brain activity was 75% lower in slow, equal-odds versions (Wessel, 2018).

**Faster is harder, up to a point.** Hasegawa et al. (2021) tested 213 university students in Japan (mean age 19.8). They pressed a key for go items, with 70% go trials. Each block had 120 trials, so 36 no-go trials. The stimulus lasted 250 ms, and the gap before the next one was 400, 600, 800 or 1000 ms. Mean commission errors per block were 7.60, 4.80, 3.30 and 2.45. At the 400 ms gap, 57% of players missed at least one go item, and errors tracked a standard attention test less well (r = .47 against .61 at 600 ms). At 800 and 1000 ms, 18% and 19% of players made no errors, so the task could not tell people apart. The authors judged that 400 ms was too fast to be a good measure.

**Self-rated impulsivity and task scores barely overlap.** A meta-analysis of 27 studies found r = .097 between multidimensional self-report and lab-task impulsivity. Pairs closest to this task were also small, for example r = .099 for lack of perseverance with prepotent response inhibition (Cyders & Coskunpinar, 2011). Another meta-analysis called relations between the two kinds of measure "consistently low to very low", yet each alone had a moderate link to daily-life impulsive behavior such as substance use, gambling and delinquency (Sharma et al., 2014).

**Group links are small and do not apply to one person.** Across 97 studies, heavy users of several drugs and alcohol, and pathological gamblers, made more errors on these tasks (Smith et al., 2014). A mega-analysis of 3,610 mostly recreational users found "limited support" for this after controls (Liu et al., 2019). Across 318 studies in 11 psychiatric disorders, commission-error effects ran from g = -0.10 to g = 0.52. The authors called the score "insufficiently sensitive or specific" to diagnose in most disorders (Wright et al., 2014).

### Art style changes the score

Lumsden et al. (2016) tested plain, points, and cowboy-shootout Go/No-Go versions (cowboys go, civilians no-go) on 84 people in a lab and 203 online. The cowboy version raised no-go errors by 28% against plain (F(2, 281) = 247.362, eta-squared = .64) and slowed go RT. The authors blamed look-alike characters, a busy background, and reluctance to shoot people. Points did not change errors or RT, and were more enjoyable than plain (d = 0.43). A fully themed stop-signal game also slowed go RT (803 ms against 607 ms; Schroeder et al., 2021).

**What this means for our art direction.** Fruit and bombs must be easy to tell apart at a glance, by shape and color. Same size, same place, plain background. No characters, story, combos, or sounds that change difficulty. Points are allowed. These are our design choices, based mainly on one study.

### How your result compares with published averages

We do not rank you against other players. We have no player data, so the only comparison is with published averages. Hasegawa et al. (2021) is the closest match to our setup. Their two fastest blocks bracket our pace, because their gap plus 250 ms stimulus gives 650 ms per trial (400 ms gap) and 850 ms per trial (600 ms gap). Both blocks had 30% no-go trials, like ours.

| Published block | Mean commission errors | Median (middle half of players) | Mean go RT |
|---|---|---|---|
| 650 ms per trial (400 ms gap) | 7.60 of 36 (21%) | 7 (4 to 10) | 306 ms |
| 850 ms per trial (600 ms gap) | 4.80 of 36 (13%) | 3 (1 to 7) | 308 ms |

Our arithmetic: on 8 bombs, those mean rates equal about 1.7 and 1.1 bombs tapped. Differences from our game: they used a keyboard and circles, 120 trials per block, 10 practice trials and young adult students. We use phone taps, fruit and bombs, 26 trials and a speed-up. Phones give slower RT scores than computers, especially Android phones (Passell et al., 2021), so do not read a gap in go RT of a few dozen ms as meaningful.

## How reliable is a short version?

Not very. Eight bombs is a snapshot, so we label the result "a 20-second snapshot". We found no peer-reviewed study of a 20-second Go/No-Go with test-retest or split-half results.

- Hedge et al. (2018) retested people 3 weeks apart on a 600-trial task, 75% go (150 no-go trials). Intraclass correlations (ICC) in their two studies were .76 and .76 for commission errors and .74 and .63 for go RT. Across seven tasks, reliabilities "ranged from 0 to .82". Tasks with robust group effects vary little between people, which hurts ranking.
- A small study (23 adults, 11 weeks apart) found most inhibition measures had good test-retest reliability, with SSRT the exception (Wöstmann et al., 2013). Across many measures, surveys had high test-retest reliability and tasks generally did not (Enkavi et al., 2019).
- In a smartphone study of 21 and 70 young adults, within-person reliability of the no-go error rate reached a moderate level after 11 no-go trials (30% no-go) and 15 (20% no-go). This tracks one person over many sessions. It does not show how well one session ranks people (Hachenberger et al., 2025). Our 8 bombs are below both counts.
- Our estimate: 8 bombs is about one twentieth of Hedge's 150. Each bomb tapped moves your commission rate by 12.5 points, so one extra tap can change your band. Many players will tap 0 or 1 bomb, so the Careful band will be crowded. Scores will move between plays.
- At the 600 ms gap, 8% of Hasegawa's players made no commission errors out of 36 (Hasegawa et al., 2021). With only 8 bombs, zero errors will be more common, and zero cannot separate people.

Our pace is a risk. Our fastest item time (650 ms) equals Hasegawa's fastest block, where 57% of players missed at least one go item. We will check missed fruit in pilot data and may slow the end.

## Say vs Play: what a gap means for this trait

Expect low agreement even from a perfect game. Self-ratings capture what you believe about your habits. The task captures one narrow fast-reaction skill (Cyders & Coskunpinar, 2011; Sharma et al., 2014). Noise adds to the gap, and with 8 bombs there is a lot of it. A gap is a conversation starter, not proof you rated yourself wrong.

Our design choice: we compare your Restraint band with your "I act on impulse" rating on the same three bands. One step apart reads "close". Two steps reads "different from how you see yourself in this game".

## What this game adds to your portrait

Our design choice (not from the literature): your Bomb Squad play sets the texture of your portrait.

- More taps on bombs gives a rougher, more scattered texture. Fewer taps gives a smoother one.
- A faster go RT gives a finer grain. A slower go RT gives a coarser one.

This is a visual mapping, not a research finding. The texture shows how you played in this round. Because the round is short, the texture can change if you play again. A "low confidence" result is shown with a note.

## How we score it

Our design choice (not from the literature): 26 trials with 8 bombs and 18 fruit, one fixed shuffled order for all players, pace from 900 to 650 ms per item. Studies used 20% to 30% no-go (Hasegawa et al., 2021; Hachenberger et al., 2025), and ours is 31%.

```
n_go = 18, n_nogo = 8
H               = fruit tapped in time
C               = bombs tapped                 (commission errors)

commission_rate = C / n_nogo
go_rt           = median RT of correct go trials, in ms
hit_rate        = (H + 0.5) / (n_go + 1)
fa_rate         = (C + 0.5) / (n_nogo + 1)
d_prime         = z(hit_rate) - z(fa_rate)     (z = inverse standard normal)

band            = Careful        if C <= 1
                  Mixed          if C is 2 or 3
                  Quick-fingered if C >= 4
```

- `commission_rate` (taps on no-go items) is the main score in the literature. Missed go items (omissions) and reaction time (RT) are secondary (Smith et al., 2014; Wright et al., 2014).
- `go_rt` is read with it, because a slow player makes few errors without better restraint (our inference).
- `d_prime` is the standard signal-detection summary (Stanislaw & Todorov, 1999). The 0.5 adjustment avoids infinite values at zero errors (Hautus, 1995).
- Anticipations: taps under 150 ms after onset are dropped from `go_rt` but not from error counts. Hachenberger et al. (2025) also treated RTs under 150 ms as invalid.
- Bands (our design choice): Careful is 0 to 1 bombs tapped (up to 12.5%), Mixed is 2 to 3 (25% to 37.5%), Quick-fingered is 4 or more (50% or more). We set them for 8 bombs and checked them against Hasegawa et al. (2021). The median player there tapped about 8% to 19% of no-go items (means 13% to 21%), so Careful sits near the typical range. Mixed starts at 25% and crosses the upper quartile edge of their fastest block (10 of 36, or 28%). Quick-fingered at 50% is well above the upper quartile edge of both blocks (28% and 19%). The bands therefore still separate typical, somewhat high and high rates. They are labels for this play, not groups of people, and the cutoffs may change once we have our own data.
- A "low confidence" flag is shown if omissions exceed 30% of go trials (6 or more of 18), or if median `go_rt` is under 200 ms with a commission rate over 70% (6 or more of 8 bombs tapped).
- No comparison with other players: we show only your own play and the published averages above.

## What we claim and what we do not

We claim:

- Bomb Squad is a quick game version of a standard task for holding back a fast reaction.
- Your score describes how you played in a 20-second snapshot: bombs tapped and tap speed.
- Self-ratings and task scores overlap only a little (about r = .1), so a gap is common.
- Published lab averages give a rough frame for your bomb count, with the setup differences stated above.

We do not claim:

- Any diagnosis or screening for ADHD, addiction, gambling problems or any other condition.
- That we measure "impulsivity" as one trait. We measure response restraint in a fast tapping game.
- That the result predicts real-life choices such as spending, drinking or work results.
- That one short play is reliable. No validation of a 20-second version exists, and 8 bombs is a snapshot.
- That a gap means you misjudge yourself, or that playing builds self-control.
- That your bomb count matches the published averages one for one. The tasks differ.

## References

Cyders, M. A., & Coskunpinar, A. (2011). Measurement of constructs using self-report and behavioral lab tasks: Is there overlap in nomothetic span and construct representation for impulsivity? *Clinical Psychology Review, 31*(6), 965-982. https://doi.org/10.1016/j.cpr.2011.06.001

Enkavi, A. Z., Eisenberg, I. W., Bissett, P. G., Mazza, G. L., MacKinnon, D. P., Marsch, L. A., & Poldrack, R. A. (2019). Large-scale analysis of test-retest reliabilities of self-regulation measures. *Proceedings of the National Academy of Sciences, 116*(12), 5472-5477. https://doi.org/10.1073/pnas.1818430116

Hachenberger, J., Mayer, A., Kerkhoff, D., Eyssel, F., Fries, S., Lonsdorf, T. B., Zech, H., Deserno, L., & Lemola, S. (2025). Within-subject reliability, occasion specificity, and validity of fluctuations of the Stroop and go/no-go tasks in ecological momentary assessment. *Behavior Research Methods, 57*(1), 29. https://doi.org/10.3758/s13428-024-02567-1

Hasegawa, A., Matsumoto, N., Yamashita, Y., Tanaka, K., Kawaguchi, J., & Yamamoto, T. (2021). Do shorter inter-stimulus intervals in the go/no-go task enable better assessment of response inhibition? *Scandinavian Journal of Psychology, 62*(2), 118-124. https://doi.org/10.1111/sjop.12679

Hautus, M. J. (1995). Corrections for extreme proportions and their biasing effects on estimated values of d'. *Behavior Research Methods, Instruments, & Computers, 27*(1), 46-51. https://doi.org/10.3758/BF03203619

Hedge, C., Powell, G., & Sumner, P. (2018). The reliability paradox: Why robust cognitive tasks do not produce reliable individual differences. *Behavior Research Methods, 50*(3), 1166-1186. https://doi.org/10.3758/s13428-017-0935-1

Liu, Y., van den Wildenberg, W. P. M., de Graaf, Y., Ames, S. L., Baldacchino, A., Bø, R., Cadaveira, F., Campanella, S., Christiansen, P., Claus, E. D., Colzato, L. S., Filbey, F. M., Foxe, J. J., Garavan, H., Hendershot, C. S., Hester, R., Jester, J. M., Karoly, H. C., Kräplin, A., . . . Wiers, R. W. (2019). Is (poly-) substance use associated with impaired inhibitory control? A mega-analysis controlling for confounders. *Neuroscience & Biobehavioral Reviews, 105*, 288-304. https://doi.org/10.1016/j.neubiorev.2019.07.006

Lumsden, J., Skinner, A., Woods, A. T., Lawrence, N. S., & Munafò, M. (2016). The effects of gamelike features and test location on cognitive test performance and participant enjoyment. *PeerJ, 4*, e2184. https://doi.org/10.7717/peerj.2184

Passell, E., Strong, R. W., Rutter, L. A., Kim, H., Scheuer, L., Martini, P., Grinspoon, L., & Germine, L. (2021). Cognitive test scores vary with choice of personal digital device. *Behavior Research Methods, 53*(6), 2544-2557. https://doi.org/10.3758/s13428-021-01597-3

Schachar, R., Logan, G. D., Robaey, P., Chen, S., Ickowicz, A., & Barr, C. (2007). Restraint and cancellation: Multiple inhibition deficits in attention deficit hyperactivity disorder. *Journal of Abnormal Child Psychology, 35*(2), 229-238. https://doi.org/10.1007/s10802-006-9075-2

Schroeder, P. A., Lohmann, J., & Ninaus, M. (2021). Preserved inhibitory control deficits of overweight participants in a gamified stop-signal task: Experimental study of validity. *JMIR Serious Games, 9*(1), e25063. https://doi.org/10.2196/25063

Sharma, L., Markon, K. E., & Clark, L. A. (2014). Toward a theory of distinct types of "impulsive" behaviors: A meta-analysis of self-report and behavioral measures. *Psychological Bulletin, 140*(2), 374-408. https://doi.org/10.1037/a0034418

Smith, J. L., Mattick, R. P., Jamadar, S. D., & Iredale, J. M. (2014). Deficits in behavioural inhibition in substance abuse and addiction: A meta-analysis. *Drug and Alcohol Dependence, 145*, 1-33. https://doi.org/10.1016/j.drugalcdep.2014.08.009

Stanislaw, H., & Todorov, N. (1999). Calculation of signal detection theory measures. *Behavior Research Methods, Instruments, & Computers, 31*(1), 137-149. https://doi.org/10.3758/BF03207704

Wessel, J. R. (2018). Prepotent motor activity and inhibitory control demands in different variants of the go/no-go paradigm. *Psychophysiology, 55*(3), e12871. https://doi.org/10.1111/psyp.12871

Wöstmann, N. M., Aichert, D. S., Costa, A., Rubia, K., Möller, H.-J., & Ettinger, U. (2013). Reliability and plasticity of response inhibition and interference control. *Brain and Cognition, 81*(1), 82-94. https://doi.org/10.1016/j.bandc.2012.09.010

Wright, L., Lipszyc, J., Dupuis, A., Thayapararajah, S. W., & Schachar, R. (2014). Response inhibition and psychopathology: A meta-analysis of go/no-go task performance. *Journal of Abnormal Psychology, 123*(2), 429-439. https://doi.org/10.1037/a0036295

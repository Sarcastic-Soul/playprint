# Risk-taking: Pump It

Pump It is a 20-second balloon game based on the Balloon Analogue Risk Task (BART). It is a snapshot of how you played five balloons today. It does not measure a risk personality.

## The game

You pump a balloon to earn coins. Each pump adds coins, but the balloon can pop on any pump, and a pop loses that balloon's coins. You can cash out at any time to bank them. You play five scored balloons in about 20 seconds, with no practice balloon. We tell you the balloon will pop somewhere between the 1st and 16th pump. The coins are not real money.

## The task it is based on

Lejuez and colleagues (2002) created the BART to measure risk taking with a behavior instead of a questionnaire. In the original study, 86 adults aged 18 to 25 played 90 balloons, each with a hidden pop point, for 5 cents per pump (paid as gift certificates). On the main (blue) balloon the pop point was uniform from pump 1 to 128, so the chance of a pop rises with every pump. The best stopping point for earnings equals the average pop point, 64 (Lejuez et al., 2002).

The standard score is "adjusted average pumps": the mean pumps on balloons that did not pop. Popped balloons are left out because a pop cuts the pumping short (Lejuez et al., 2002).

## What the research says

- **Early results looked strong.** Adjusted pumps correlated with sensation seeking (r = .35), Barratt impulsiveness (r = .28), gambling attitudes (r = .44), cigarettes per day (r = .36) and not wearing a seatbelt (r = .25) (Lejuez et al., 2002). The sample was recruited with the ad "Are you a risk taker?", and the authors say the analyses need a replication.
- **Later work finds weaker links.** A meta-analysis of 22 studies (2,120 people) found r = .14 with sensation seeking and r = .10 with impulsivity (Lauriola et al., 2014).
- **Tasks and questionnaires often disagree.** Frey et al. (2017) gave 39 risk measures to 1,507 adults. Behavioral tasks, including the BART, correlated r = .06 on average with questionnaires and r = .08 with each other. Their link to how often people really take risks was about r = .03. The authors write that behavioral tasks "may thus not be suitable instruments for measuring general risk preference". Steiner and Frey (2021) report the BART's largest correlation with any other measure in that battery was r = .16. In their own online study (772 people) the average was r = .08, and they say the BART "may be a relatively reliable task, but it remains unclear what it measures".
- **People usually pump less than the best strategy.** In the original study the average adjusted pumps on the blue balloon were 29.4 (SD 13.0), against a best stopping point of 64. That is about 46 percent of the best point (Lejuez et al., 2002; the ratio is our arithmetic). That group did not know the pop range. Dropping popped balloons from the score also pulls it down (De Groot, 2020).

Other things change scores:

- **Learning.** Players start without knowing the pop range, so early pumps are guesses (De Groot, 2020).
- **Skill.** Some players work out the best strategy. That is problem solving, not taste for risk (De Groot, 2020).
- **Pops hide intent.** A pop cuts off how many pumps the person wanted. Dropping popped balloons helps but still biases scores downward (De Groot, 2020).
- **Real money.** Real rewards made people more careful after losses than hypothetical ones (Xu et al., 2016; Xu et al., 2018). Our coins are hypothetical.
- **Game skin.** A review of 33 studies found gamified tests were generally validated, but mixing game skill with the target ability was a problem (Lumsden et al., 2016). We found no study of a gamified 5-balloon BART.

## How reliable is a short version?

The full task is fairly stable. In 39 adults tested about 11.5 days apart on 60 balloons, total adjusted pumps correlated r = .77. Each 20-balloon subset gave r = .66, .75 and .78 (White et al., 2008).

Longer gaps look worse. An online study with 30 balloons and about one month between sessions found retest r from .42 to .73 depending on the pop distribution (Steiner & Frey, 2021). Across all behavioral tasks, six-month retest averaged .46, versus .68 for questionnaires (Frey et al., 2017).

Five balloons is a snapshot, and a much noisier one than the 30-balloon version used in current practice or the 60 to 90 balloons used in the lab. We found no validated BART with 5 balloons. Our estimate (not from the literature): applying the Spearman-Brown formula to White's 20-balloon values gives about .33 to .47 for 5 balloons. This assumes all balloons behave alike and ignores dropped popped balloons, so real values are probably lower. If half the balloons pop, the score rests on 2 or 3 of them. For this reason every result is labeled "a 20-second snapshot", and one round can easily differ from the next.

## Say vs Play: what a gap means for this trait

A gap between what you say and how you play is expected here. Behavioral tasks and questionnaires share very little in large studies (Frey et al., 2017), and our version is very short and noisy. A gap does not mean you misjudge yourself.

For the "Say" side we use one question: "How willing are you to take risks, in general?" (0 to 10). In a field experiment with 450 adults, it predicted paid lottery choices, and the authors found it the best all-round predictor of risky behavior in their data (Dohmen et al., 2011). We read the working-paper version for study details.

We show the two results side by side, with replays of the balloons as receipts. We call a gap meaningful only if a repeat play shows the same pattern.

## How we score it

Our design choice (not from the literature) unless a source is named.

```
pop points (fixed list, same for everyone): 6, 14, 3, 11, 9
                                            (mean 8.6; uniform range 1..16)
A = mean pumps on balloons you cashed out (not popped)
    need at least 2 cashed balloons, else "not enough data, play again"
S = A / 8
band: S < 0.7 -> "careful in this game"
      0.7 to 1.1 -> "balanced"
      S > 1.1 -> "bold"
label: "a 20-second snapshot"
```

- **Balloons:** 5 scored, no practice. We aim for about 20 seconds in total. We have not timed real players yet.
- **Pop range:** uniform over 1 to 16, the same structure as Lejuez et al. (2002). A balloon pops on the pump equal to its pop point. If you plan to stop after n pumps, you bank those n pumps only when the pop point is above n, which has probability (16 - n) / 16. So the expected pumps banked is n x (16 - n) / 16. This peaks at n = 8 (8 x 8 / 16 = 4). That derivation is our arithmetic. A small maximum follows a simulation study favoring 10 to 16 pumps (Di Plinio et al., 2022), which did not test people. We tell the player the range so early pumps are not blind guesses (De Groot, 2020).
- **Fixed list:** everyone gets the same five pop points, so nobody gets a lucky or unlucky draw. Fixing the sequence follows Lejuez et al. (2002). The list is 6, 14, 3, 11, 9, with a mean of 8.6, close to the 8.5 mean of the full 1 to 16 range. Players who replay could learn the list, so we log plays.
- **A:** the standard adjusted-pump score (Lejuez et al., 2002). We need at least 2 cashed balloons. With fewer, we show "not enough data, play again" instead of a result.
- **S:** A divided by 8. Near 1 means close to the best strategy.
- **Bands:** the cut points 0.7 and 1.1 are our suggestion. We plan to recalibrate with our own data once we have enough plays. The "Say" answer maps to 0 to 3, 4 to 6 and 7 to 10. We show bands, not a numeric difference.
- **Display:** the label "a 20-second snapshot", no decimals.
- **Logged:** pumps per balloon, self-rating, repeat plays, so we can estimate our own retest reliability later.

### What we compare your play with

We have no data from other players, so we do not compare you with other people. We compare your play with two fixed reference points:

1. **The 8-pump best strategy.** This is the stopping point that earns the most coins on average with a 1 to 16 pop range (our arithmetic above). S tells you how far you were from it.
2. **What research found about how people usually play.** In the 2002 study, people stopped well short of the best point (about 46 percent of it on the blue balloon) (Lejuez et al., 2002). Our version tells you the pop range and uses a short range, so we cannot say where players will land, and we do not quote a typical S. If you stop below 8, you are playing the way that long study found most people did, but not necessarily the way people play this short version.

We show no percentile or "riskier than X percent of people". Published averages come from a different task length, reward and sample.

### What this game adds to your portrait

Our design choice (not from the literature). Your pumps set the shape of your portrait. Bolder play (higher S) gives a more spiky, expansive shape. Careful play gives a smaller, rounder one. This is a visual choice to make the result easy to read and compare with your "Say" answer. It is not a measured trait, and it can change from one play to the next.

## What we claim and what we do not

We claim:

- This game is a very short version of the BART, used in psychology research since 2002 (Lejuez et al., 2002).
- People who pump more in the full task tend to report slightly more sensation seeking, on average, but the link is small (Lauriola et al., 2014).
- The full-length task gives similar results about two weeks later (r = .77 over 60 balloons, not 5) (White et al., 2008).
- In the original study, people on average stopped well short of the best point (Lejuez et al., 2002).
- Your result shows how you played these five balloons today.

We do not claim:

- That the game measures your risk personality, financial risk, gambling or addiction risk, or driving safety. No diagnosis.
- That the 5-balloon version is validated or reliable.
- That a Say vs Play gap means you are fooling yourself.
- That more pumping is worse. Cautious stopping costs coins but is not a flaw (Lejuez et al., 2002).
- That results predict real-money behavior (Xu et al., 2016; Xu et al., 2018).
- Any ranking against other players, or any use for hiring, lending or health decisions.

## References

De Groot, K. (2020). Burst beliefs: Methodological problems in the Balloon Analogue Risk Task and implications for its use. *Journal of Trial and Error, 1*(1). https://doi.org/10.36850/mr1

Di Plinio, S., Pettorruso, M., & Ebisch, S. J. H. (2022). Appropriately tuning stochastic-psychometric properties of the Balloon Analog Risk Task. *Frontiers in Psychology, 13*, Article 881179. https://doi.org/10.3389/fpsyg.2022.881179

Dohmen, T., Falk, A., Huffman, D., Sunde, U., Schupp, J., & Wagner, G. G. (2011). Individual risk attitudes: Measurement, determinants, and behavioral consequences. *Journal of the European Economic Association, 9*(3), 522-550. https://doi.org/10.1111/j.1542-4774.2011.01015.x (Study details read in the working-paper version: Dohmen, T., Falk, A., Huffman, D., Sunde, U., & Schupp, J. (2009). *ROA Research Memoranda, No. 6*. https://doi.org/10.26481/umaror.2009006)

Frey, R., Pedroni, A., Mata, R., Rieskamp, J., & Hertwig, R. (2017). Risk preference shares the psychometric structure of major psychological traits. *Science Advances, 3*(10), Article e1701381. https://doi.org/10.1126/sciadv.1701381

Lauriola, M., Panno, A., Levin, I. P., & Lejuez, C. W. (2014). Individual differences in risky decision making: A meta-analysis of sensation seeking and impulsivity with the Balloon Analogue Risk Task. *Journal of Behavioral Decision Making, 27*(1), 20-36. https://doi.org/10.1002/bdm.1784

Lejuez, C. W., Read, J. P., Kahler, C. W., Richards, J. B., Ramsey, S. E., Stuart, G. L., Strong, D. R., & Brown, R. A. (2002). Evaluation of a behavioral measure of risk taking: The Balloon Analogue Risk Task (BART). *Journal of Experimental Psychology: Applied, 8*(2), 75-84. https://doi.org/10.1037/1076-898X.8.2.75

Lumsden, J., Edwards, E. A., Lawrence, N. S., Coyle, D., & Munafo, M. R. (2016). Gamification of cognitive assessment and cognitive training: A systematic review of applications and efficacy. *JMIR Serious Games, 4*(2), Article e11. https://doi.org/10.2196/games.5888

Steiner, M. D., & Frey, R. (2021). Representative design in psychological assessment: A case study using the Balloon Analogue Risk Task (BART). *Journal of Experimental Psychology: General, 150*(10), 2117-2136. https://doi.org/10.1037/xge0001036

White, T. L., Lejuez, C. W., & de Wit, H. (2008). Test-retest characteristics of the Balloon Analogue Risk Task (BART). *Experimental and Clinical Psychopharmacology, 16*(6), 565-570. https://doi.org/10.1037/a0014083

Xu, S., Pan, Y., Qu, Z., Fang, Z., Yang, Z., Yang, F., Wang, F., & Rao, H. (2018). Differential effects of real versus hypothetical monetary reward magnitude on risk-taking behavior and brain activity. *Scientific Reports, 8*, Article 3712. https://doi.org/10.1038/s41598-018-21820-0

Xu, S., Pan, Y., Wang, Y., Spaeth, A. M., Qu, Z., & Rao, H. (2016). Real and hypothetical monetary rewards modulate risk taking in the brain. *Scientific Reports, 6*, Article 29520. https://doi.org/10.1038/srep29520

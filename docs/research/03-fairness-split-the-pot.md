# Fairness: Split the Pot

A 15-second ultimatum game that shows how much you offer when a split can be refused, and the lowest offer you accept. Coins are points, not money, and the result is a prompt to think, not a verdict.

## The game

The first screen says it plainly: your partner is a simulated partner, not a real person, and coins are points, not money. First you split 10 coins. If the partner accepts your offer, you both keep the coins. If not, both get nothing. Then you answer two offers from the partner as the responder, accept or reject, and rejecting means both get nothing. The second offer depends on your first answer, so the game narrows down your lowest acceptable offer in just two answers.

## The task it is based on

Güth, Schmittberger and Schwarze (1982) introduced the ultimatum game. One player proposes a split. The other accepts, or rejects so both get nothing. A player who only wants money should accept any offer above zero. Many do not.

The proposer's offer mixes two motives: real generosity, and fear that a low offer will be refused (Oosterbeek et al., 2004). The responder's minimum acceptable offer is different: willingness to pay to enforce fairness. So we report two numbers, never one "fairness score".

## What the research says

**Typical results.** A meta-analysis of 37 papers and 75 results found proposers offer about 40% of the pot, and about 16% of offers are rejected. These come from paid games (Oosterbeek et al., 2004). In industrialized societies, mean offers were close to 44%, the most common offer was 50%, and offers below 20% were rejected with probability .40 to .60 (Henrich et al., 2001). In an online sample, the mean offer was 48.1% and the mean minimum acceptable offer was 33.7% (Amir et al., 2012).

**Culture.** Across 15 small-scale societies, mean offers ranged from 26% to 58%. The Hadza rejected 43% of offers at 20% or less. The Tsimane and Machiguenga almost never rejected, but the Au and Gnau rejected some offers above 50% (Henrich et al., 2001). In the meta-analysis, responder behavior differed by region and proposer behavior did not (Oosterbeek et al., 2004). So 5 of 10 is not "normal" everywhere.

**Dictator game versus ultimatum game.** In the dictator game the other player cannot refuse, so fear of rejection is removed. In a meta-study of 129 papers, dictators gave 28.35% on average, and 36.11% gave nothing (Engel, 2011). So an ultimatum offer near 40% is partly strategy. We call our offer score "giving under risk of rejection".

**Small personality links.** A meta-analysis of 770 studies found trait-game correlations from -.18 to .26. Honesty-Humility predicted behavior in most games (rho = .09 to .26) but almost not at all for the ultimatum responder (rho = .02). The best trait for that role was HEXACO Agreeableness at rho = .12, about 1.4% of shared variance (our arithmetic). No single trait reached rho = .10 in every game (Thielmann et al., 2020). Giving and enforcing look like different tendencies: cooperation was not correlated with norm-enforcing punishment (Peysakhovich et al., 2014).

**Points versus real stakes.** Our game is points only, close to hypothetical play. Evidence is mixed. Online, ultimatum offers were 46.1% with no stakes and 49.7% with up to $1, a marginal difference. Minimum acceptable offers did not differ significantly (Amir et al., 2012). When imagined stakes rose from CZK 20 to 200,000, minimum acceptable offers fell from 41.9% to 30.1% (Novakova & Flegr, 2013). Patterns may hold, but exact levels can differ.

## How reliable is a short version?

Not very. This is a 15-second snapshot: one offer and two responses, three decisions in all. We found no published test-retest figure for a single ultimatum offer or minimum acceptable offer, so we quote no reliability number.

Related findings are mixed. An ultimatum game run twice, one week apart, gave acceptance-rate correlations above .60, but with many offers per session (Gilam et al., 2019). A general cooperative tendency was stable over about 124 days (Peysakhovich et al., 2014). In a four-country replication, dictator and public goods giving correlated about .21 pooled, and punishment was mostly unrelated to cooperation (Reigstad et al., 2017). Over years, experimental social-preference measures were only weakly stable (Chuang & Schechter, 2015).

Two limits are built into our design. Two answers only narrow your minimum acceptable offer to a band of 2 coins (or an open end). And because the second offer depends on the first answer, we cannot spot inconsistent answers, which were more common without stakes (Amir et al., 2012). We label every result "low confidence, 3 decisions".

## Say vs Play: what a gap means for this trait

Trait-to-game correlations are below .27 (Thielmann et al., 2020), so a gap between what you said and what you did is common. It does not mean you misjudged yourself. We show it as a prompt to look at the replays.

## How we score it

Our design choice (not from the literature), except where cited.

```
Offer score    G = 10 * offer_coins              (offer 0..10, integers)

Responses      Offer 1 is 3 of 10.
               accept 3 -> Offer 2 is 1 of 10
               reject 3 -> Offer 2 is 5 of 10

MAO band       MAO = lowest offer (in coins) you would accept
  accept 3, accept 1    MAO in 0..1     MAO_hat = 0.5
  accept 3, reject 1    MAO in 2..3     MAO_hat = 2.5
  reject 3, accept 5    MAO in 4..5     MAO_hat = 4.5
  reject 3, reject 5    MAO >= 6        MAO_hat = 6  (shown as "60 or more")

Enforcement    E = 10 * MAO_hat     (0..100; midpoint of the band, lower edge if open-ended)

Gap            gap = G - Say   (and E - Say, shown separately)
               shown only if |gap| >= 20 points, otherwise "close match"

Bands          0-39, 40-59, 60-100. No decimals.
Comparison     Your offer is shown next to published results, no percentiles.
```

- **MAO band**: an accepted offer means MAO is at or below it. A rejected offer means MAO is above it. Two answers give the bands above.
- **E**: how much fairness you demanded, not how fair you are.
- **Say**: the Fairness slider, rescaled to 0-100.
- **Comparison**: your offer next to the 40% mean (Oosterbeek et al., 2004), the 44% mean and 50% mode in industrialized societies, and the 26% to 58% range across small-scale societies (Henrich et al., 2001). Your minimum acceptable offer sits next to the 33.7% online mean (Amir et al., 2012).
- **20-point gap rule and band edges**: our placeholders, chosen because the steps are coarse.
- **Simulated partner**: when it judges your offer, it follows published rejection patterns. Offers of 0 or 1 coins (below 20%) are rejected half the time, the middle of the .40 to .60 range (Henrich et al., 2001). Offers of 2 or more coins are rejected 10% of the time, kept below the 16% overall average (Oosterbeek et al., 2004) because that average includes the low offers. The 10% is our estimate. Its answer does not change your scores.

**Why no deception.** Some studies show offers as if they came from other people (Gilam et al., 2019). We do not. The partner is labelled simulated from the first screen.

### What this game adds to your portrait

Our design choice (not from the literature). Your offer sets the color warmth of the portrait: a fairer, more generous offer gives warmer color. Your minimum acceptable offer sets edge sharpness: a higher E gives sharper edges.

## What we claim and what we do not

We claim:

- In this game you offered X of 10 and turned down offers of Y or less.
- In studies, offers average about 4 of 10, and low offers are often turned down. Many people pay to punish unfairness.
- Cutoffs differ by culture and context. There is no single right answer.
- Giving and enforcing differ, and self-ratings overlap only a little with game choices.

We do not claim:

- That the score is a trait, a type, or stable over time.
- That the offer measures generosity alone, or that no-money play equals paid play.
- That it predicts real-world behavior, honesty or character, or shows any HEXACO trait.
- Any clinical or diagnostic statement.
- That the published figures describe you or your culture, or that the partner is a real person.

## References

Amir, O., Rand, D. G., & Gal, Y. K. (2012). Economic games on the Internet: The effect of $1 stakes. *PLoS ONE, 7*(2), e31461. https://doi.org/10.1371/journal.pone.0031461

Chuang, Y., & Schechter, L. (2015). Stability of experimental and survey measures of risk, time, and social preferences: A review and some new results. *Journal of Development Economics, 117*, 151-170. https://doi.org/10.1016/j.jdeveco.2015.07.008

Engel, C. (2011). Dictator games: A meta study. *Experimental Economics, 14*(4), 583-610. https://doi.org/10.1007/s10683-011-9283-7

Gilam, G., Abend, R., Shani, H., Ben-Zion, Z., & Hendler, T. (2019). The anger-infused Ultimatum Game: A reliable and valid paradigm to induce and assess anger. *Emotion, 19*(1), 84-96. https://doi.org/10.1037/emo0000435

Güth, W., Schmittberger, R., & Schwarze, B. (1982). An experimental analysis of ultimatum bargaining. *Journal of Economic Behavior & Organization, 3*(4), 367-388. https://doi.org/10.1016/0167-2681(82)90011-7

Henrich, J., Boyd, R., Bowles, S., Camerer, C., Fehr, E., Gintis, H., & McElreath, R. (2001). In search of homo economicus: Behavioral experiments in 15 small-scale societies. *American Economic Review, 91*(2), 73-78. https://doi.org/10.1257/aer.91.2.73

Novakova, J., & Flegr, J. (2013). How much is our fairness worth? The effect of raising stakes on offers by proposers and minimum acceptable offers in dictator and ultimatum games. *PLoS ONE, 8*(4), e60966. https://doi.org/10.1371/journal.pone.0060966

Oosterbeek, H., Sloof, R., & van de Kuilen, G. (2004). Cultural differences in ultimatum game experiments: Evidence from a meta-analysis. *Experimental Economics, 7*(2), 171-188. https://doi.org/10.1023/B:EXEC.0000026978.14316.74

Peysakhovich, A., Nowak, M. A., & Rand, D. G. (2014). Humans display a "cooperative phenotype" that is domain general and temporally stable. *Nature Communications, 5*, 4939. https://doi.org/10.1038/ncomms5939

Reigstad, A. G., Strømland, E. A., & Tinghög, G. (2017). Extending the cooperative phenotype: Assessing the stability of cooperation across countries. *Frontiers in Psychology, 8*, 1990. https://doi.org/10.3389/fpsyg.2017.01990

Thielmann, I., Spadaro, G., & Balliet, D. (2020). Personality and prosocial behavior: A theoretical framework and meta-analysis. *Psychological Bulletin, 146*(1), 30-90. https://doi.org/10.1037/bul0000217

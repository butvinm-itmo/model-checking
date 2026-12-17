#set document(title: "Crossroad models — Deadlock and starvation equivalence")
#set page(paper: "a4", margin: (x: 24mm, y: 19mm), numbering: "1")
#set text(size: 11pt, lang: "en")
#set par(leading: 0.58em)
#show heading.where(level: 1): set text(size: 16pt, fill: rgb("#205c50"))
#let policy = math.cal("A")

= Definition 1. Road

A road is a FIFO queue of cars with capacity $K in NN^+ union {infinity}$.
Time advances in discrete ticks $i in NN_0$. We identify true and false
with $1$ and $0$, respectively.

At tick $i$, the road has three quantities of interest.

- $Q_i in NN_0$, with $Q_i <= K$, is the number of cars waiting before arrivals.
- $A_i in {0, 1}$ indicates whether a car arrives.
- $B_i in {0, 1}$ indicates whether the road is blocked.

A road is *occupied* if a car is waiting or arrives during the current tick.

$ H_i = [Q_i + A_i > 0] $

One car *crosses* if the road is occupied and unblocked.

$ C_i = H_i and not B_i $

The queue starts empty. After accounting for the crossing, any car exceeding
the queue capacity takes the diversion.

$ Q_0 = 0, quad Q_(i+1) = min(K, Q_i + A_i - C_i) $

= Definition 2. Crossroad

A crossroad $X_(bold(K)) = (R^0, R^1, R^2, R^3)$ consists of four roads.
The roads are numbered counterclockwise, starting from North.

$ 0: "North", quad 1: "West", quad 2: "South", quad 3: "East" $

Each road $R^r$ has its own capacity $K^r$. The capacity vector is

$ bold(K) = (K^0, K^1, K^2, K^3) in (NN^+ union {infinity})^4. $

The queue state of the crossroad at tick $i$ is

$ bold(Q)_i = (Q_i^0, Q_i^1, Q_i^2, Q_i^3). $

We use $bold(A)_i$, $bold(H)_i$, $bold(B)_i$ and $bold(C)_i$ for the
corresponding arrival, occupancy, blocking and crossing vectors.
All four roads update simultaneously according to

$ Q_0^r = 0, quad Q_(i+1)^r = min(K^r, Q_i^r + A_i^r - C_i^r). $

= Definition 3. Arrival and blocking policies

== Arrival policy

An arrival sequence is a function $A: NN_0 -> {0, 1}$. An *arrival policy*
is a set $policy subset.eq {0, 1}^(NN_0)$ of admissible sequences.
Each road $R^r$ has its own policy $policy^r$. The four sequences can be
chosen independently.

We use a *minimum arrival gap* $N in NN^+$. At most one car may arrive
in any $N$ consecutive ticks.

$ policy_N = { A in {0, 1}^(NN_0) ∣ forall i in NN_0, quad sum_(j=i)^(i+N-1) A_j <= 1 } $

For $N = 1$, the condition reduces to $A_i <= 1$, which holds for every
binary sequence. Thus $policy_1 = {0, 1}^(NN_0)$ (unrestricted traffic).

#pagebreak()

== Blocking policy

A *memoryless blocking policy* determines which roads are blocked solely
from their current occupancy.

$ B: {0, 1}^4 -> {0, 1}^4, quad bold(B)_i = B(bold(H)_i) $

Under *right-hand priority*, a road is blocked if the road to its right is occupied.

$ B_i^r = H_i^((r+1) mod 4) $

= Definition 4. Deadlock and starvation

An *execution* is an infinite sequence of queue states and arrivals satisfying
the initial condition, transition rules, arrival policies and blocking policy.
Road indices $r$ range over ${0, 1, 2, 3}$. In LTL, $H^r$ and $C^r$ refer to
occupancy and crossing at the current tick. The operator $upright(F)$ includes
the current tick.

== Deadlock

An execution reaches a deadlock if at some tick at least one road is occupied
and no car crosses from that tick onward.

$ exists i in NN_0, quad (exists r, H_i^r) and (forall j >= i, forall r, not C_j^r) $

A crossroad is *deadlock-free* if every admissible execution satisfies

$ upright(G) ((or.big_r H^r) ==> upright(F) (or.big_r C^r)) $

== Starvation

A road $R^r$ experiences starvation if it is occupied at some tick and no
car from that road crosses from that tick onward.

$ exists i in NN_0, quad H_i^r and (forall j >= i, not C_j^r) $

A crossroad is *starvation-free* if every admissible execution satisfies

$ and.big_r upright(G) (H^r ==> upright(F) C^r) $

Deadlock implies starvation of at least one road. The converse need not hold.

== Remark on fairness

Demand persists until service. If a road is occupied and no car crosses from
it, at least one car remains in its queue because $K^r >= 1$.

$ upright(G) ((H^r and not C^r) ==> upright(X) H^r) $

With occupancy as the premise and crossing as the response, starvation
freedom for road $r$ is therefore equivalent to both formulas on lecture slide 31.

- *Weak fairness* #h(1em) $upright(F G) H^r ==> upright(G F) C^r$
- *Strong fairness* #h(1em) $upright(G F) H^r ==> upright(G F) C^r$

An unserved road stays occupied forever, violating both formulas. Conversely,
if every demand is served, recurring demand entails recurring crossings.

Fairness based on enabledness alone would allow starvation. A permanently
blocked road can stay occupied without ever being enabled to cross.

#pagebreak()

= Examples

Vectors follow the order North, West, South, East.

#let example(file, title, capacity, rules, caption) = block(breakable: false)[
  #text(size: 12pt, weight: "bold", title)
  #v(2mm)
  #block(radius: 3mm, clip: true, image("figures/" + file + ".svg", width: 100%, alt: caption))
  #v(1mm)
  #set text(size: 10pt)
  $bold(K) = #capacity$ \
  #text(fill: rgb("#205c50"), rules)
  #v(1mm)
  #caption
]

#grid(
  columns: (1fr, 1fr), column-gutter: 10mm, row-gutter: 9mm,
  example("deadlock", [Unbounded queues · Deadlock], $(infinity, infinity, infinity, infinity)$,
    [$N = 1$ · Right-hand priority],
    "Each car at the front waits for the car on its right. No car can ever cross."),
  example("simultaneous", [Three-car queues · Joint crossing], $(3, 3, 3, 3)$,
    [$N = 3$ · Right-hand priority],
    "North and South arrive together. Both cross in the same tick because West and East are empty."),
  example("overflow", [Boolean queues · Overflow], $(1, 1, 1, 1)$,
    [$N = 1$ · Right-hand priority],
    "West crosses while North waits. The second car from North takes the diversion."),
  example("starvation", [Mixed capacities · Starvation], $(infinity, 3, 1, 3)$,
    [$N = 1$ · North–South priority],
    "If a car arrives from North every tick, the three cars waiting on West are never served."),
)

#pagebreak()

= Problem statement

Can changing queue capacities affect whether a crossroad can reach a
deadlock or whether a particular road can experience starvation?

Consider two crossroads $X_(bold(K))$ and $X_(bold(L))$ as defined in
Definitions 1–4, with arbitrary capacity vectors

$ bold(K), bold(L) in (NN^+ union {infinity})^4. $

Both crossroads start with empty queues and share the following policies.

- Both models use the same minimum arrival gaps $bold(N) = (N_0, N_1, N_2, N_3)$.
  Each road $r$ has arrival policy $policy^r = policy_(N_r)$ with $N_r in NN^+$.
- Both models use the same memoryless blocking policy $B$, which depends
  only on the current occupancy vector.

Write $X models phi$ if every admissible execution of $X$ satisfies $phi$.
Two models agree on a property if either both satisfy it or both admit a
counterexample. Their counterexamples may use different arrival sequences.

== Conjecture 1. Deadlock equivalence

Let $phi_D = upright(G) ((or.big_r H^r) ==> upright(F) (or.big_r C^r))$.
Changing capacities preserves deadlock freedom.

$ (X_(bold(K)) models phi_D) <==> (X_(bold(L)) models phi_D). $

== Conjecture 2. Starvation equivalence

Let $phi_S^r = upright(G) (H^r ==> upright(F) C^r)$. Changing capacities
preserves starvation freedom for each road $r$ individually.

$ (X_(bold(K)) models phi_S^r) <==> (X_(bold(L)) models phi_S^r). $

= Right-hand priority

*Both conjectures hold.* One execution refutes all five properties for
every capacity vector. Let one car arrive on each road at tick 0 and
let no further cars arrive.

$ bold(A)_0 = (1, 1, 1, 1), quad bold(A)_t = bold(0) quad "for all" t >= 1. $

Each road receives only one car, so every minimum gap is respected.
At tick 0 every road is occupied and blocked by its right neighbour.
No car crosses. Every queue can hold its one car, so all four roads
remain occupied. The same argument applies at every subsequent tick.

This execution is a deadlock, and every road starves under Definition 4.
Thus for every capacity vector $bold(K)$,

$ not (X_(bold(K)) models phi_D) quad "and" quad forall r, not (X_(bold(K)) models phi_S^r). $

The models agree because all five properties fail. We now ask whether
both conjectures hold for every memoryless blocking policy $B$, keeping
$B$ fixed across the two models being compared.

#pagebreak()

= General case. Proof of Conjecture 1

== Step 1. Reduction to deadlock reachability

Let $D(bold(K))$ mean that some admissible execution of $X_(bold(K))$
reaches a deadlock as defined in Definition 4.

Conjecture 1 is equivalent to

$ D(bold(K)) <==> D(bold(L)). $

Since $bold(K)$ and $bold(L)$ are arbitrary, it suffices by symmetry to prove

$ D(bold(K)) ==> D(bold(L)). $

== Step 2. Unfold deadlock reachability

Assume $D(bold(K))$. By Definition 4, there exists an admissible execution
of $X_(bold(K))$ and a tick $i$ such that

$ (exists r, H_i^r) and (forall j >= i, forall r, not C_j^r). $

By Definition 1, $C_j^r = H_j^r and not B_j^r$. Hence $not C_j^r$ is
equivalent to $H_j^r ==> B_j^r$. Substituting gives

$ (exists r, H_i^r) and (forall j >= i, forall r, H_j^r ==> B_j^r). $

At least one road is occupied at tick $i$. At every tick from $i$ onward,
each road that is occupied at that tick is blocked.

Both models use the same blocking policy $B$, which depends only on the
current occupancy vector $bold(H)$. To prove $D(bold(L))$, it therefore
suffices to construct one admissible execution of $X_(bold(L))$ that reaches
the occupancy vector observed at tick $i$ and retains it forever. As long as
that vector persists, every occupied road remains blocked.

== Step 3. Extract the occupancy vector

Let $bold(h) = bold(H)_i$ in the execution from Step 2. Taking $j = i$
and using $bold(B)_i = B(bold(h))$ gives

$ bold(h) != bold(0) quad "and" quad forall r, h^r ==> B(bold(h))^r. $

== Step 4. Construct an execution of $X_(bold(L))$

In $X_(bold(L))$, choose the arrival sequence

$ bold(A)_0 = bold(h), quad bold(A)_t = bold(0) quad "for all" t >= 1. $

Each road receives at most one car over the entire execution, so this
sequence satisfies every allowed arrival policy, regardless of the minimum gap.

The queues start empty, so $bold(H)_0 = bold(h)$. By Step 3, no car crosses.
Since $L^r >= 1$ and $h^r in {0, 1}$, every arriving car fits in its queue.

$ Q_1^r = min(L^r, h^r) = h^r quad "for every" r. $

== Step 5. Prove persistence

We have $bold(Q)_1 = bold(h)$. Suppose $bold(Q)_t = bold(h)$ for some
$t >= 1$. No cars arrive, so $bold(H)_t = bold(h)$. The blocking policy is
memoryless and again yields $B(bold(h))$. Hence $bold(C)_t = bold(0)$,
and the transition rule gives $bold(Q)_(t+1) = bold(h)$.

By induction, the queues retain $bold(h)$ forever. At least one road remains
occupied and no car ever crosses. Thus $D(bold(L))$ holds by Definition 4.
By Step 1, this proves Conjecture 1. #h(1fr) $square.stroked$

#pagebreak()

= General case. Disproof of Conjecture 2

Changing a single queue capacity can change whether another road can
starve. The following counterexample uses the same arrival policies and
the same memoryless blocking policy in both models. It uses no deadlock.

== Step 1. Fix the two models

Write N, W, S and E for North, West, South and East. In that order, let

$ bold(K) = (1, 1, 1, 1), quad bold(L) = (1, 1, 2, 1). $

The minimum arrival gaps are $bold(N) = (1, 2, 3, 6)$ ticks in North, West,
South, East order. Only South's capacity changes.

Whenever at least one road is occupied, exactly one car crosses.
If North is occupied, use the following rule. Each row specifies the
*exact* set of occupied roads, including new arrivals.

#let proof-table(columns, header, ..cells) = align(center, table(
  columns: columns, align: center, stroke: none, inset: (x: 9pt, y: 4pt),
  table.header(..header), table.hline(stroke: 0.5pt), ..cells,
))

#proof-table(2, ([*Occupied roads*], [*Road served*]),
  [N, W, S, E], [West],
  [N, S, E], [East],
  [N, W, S], [South],
  [Any other set containing N], [North],
)

If North is empty, serve the first occupied road in the order W, S, E.
This defines a blocking policy of the form in Definition 3. It depends
only on occupancy and always allows progress when there is demand.

== Step 2. North can starve when South holds two cars

Start with empty queues in $X_(bold(L))$. At tick 0, cars arrive on N and W.
At tick 1, a car arrives only on N. North crosses both times, leaving one
car on West. At tick 2, one more car arrives on North and waits forever.

The table gives the other three roads' arrivals and queue lengths. Repeat
the six rows indefinitely, starting at tick 2. North stays occupied and
receives no further arrivals.

#proof-table(4, ([*Offset*], [*Arrivals*], [*Road served*], [*Queues after the tick (W, S, E)*]),
  [0], [W, S, E], [West],  [$(1, 1, 1)$],
  [1], [None],    [West],  [$(0, 1, 1)$],
  [2], [W],       [West],  [$(0, 1, 1)$],
  [3], [S],       [East],  [$(0, 2, 0)$],
  [4], [W],       [South], [$(1, 1, 0)$],
  [5], [None],    [South], [$(1, 0, 0)$],
)

The gaps are exactly 2, 3 and 6 ticks, including across repetitions.
The last row restores the initial queues on W, S and E. North never
crosses from tick 2 onward. The second place on South is used at offset 3
and supplies the second consecutive crossing at offset 5.

#pagebreak()

== Step 3. North cannot starve when South holds one car

Suppose North starves in $X_(bold(K))$. From some tick onward, North
is always occupied and never crosses. By the three exceptional rows of
the blocking rule, South must be occupied at every such tick, and exactly
one of West, South and East crosses.

*South cannot cross twice in succession.* If it crossed at ticks $t$ and
$t+1$, it would still have to be occupied at $t+2$. That requires three
distinct cars. At most one was queued before tick $t$, and at most one
can arrive in the three ticks $t, t+1, t+2$. This gives at most two cars.

*Every South crossing requires a fresh East arrival on the next tick.*
When South crosses, East is empty. On the next tick, South cannot cross
again and North is still waiting. Either West or East must cross, and
both cases require East to be occupied. Its car must therefore have
arrived on that tick.

Now consider any 24 consecutive ticks of the supposed starvation.
The number 24 makes the following bounds sum to less than the number
of ticks.

- *West* can serve at most $1 + 24/2 = 13$ cars, including one initially queued.
- *East* can serve at most $1 + 24/6 = 5$ cars by the same reasoning.
- *South* can serve at most $24/6 = 4$ cars. Each crossing requires a
  distinct East arrival in the 24-tick interval shifted forward by one tick.

Together these roads can serve at most $13 + 5 + 4 = 22$ cars. Yet the
policy requires 24 crossings while North waits. This contradiction proves
that North cannot starve in $X_(bold(K))$.

== Conclusion

For the North road, indexed by $0$, we have

$ X_(bold(K)) models phi_S^0 quad "and" quad not (X_(bold(L)) models phi_S^0). $

This disproves Conjecture 2. The difference is in the existence of a
starvation execution, even when each model may choose its own arrivals.

= What changing queue capacity preserves

#proof-table(3, ([*Blocking policy*], [*Deadlock freedom*], [*Starvation freedom per road*]),
  [Right-hand priority], [Preserved], [Preserved],
  [General case], [Preserved], [Can change],
)

For any fixed occupancy-based policy and minimum arrival gaps, the Boolean
model suffices to check deadlock freedom. Its $2^4 = 16$ queue configurations
exclude any additional state needed to track arrival gaps.

For starvation freedom, the blocking rule matters. In the example above,
both models are deadlock-free, yet the Boolean model misses the possibility
that North starves when South can hold two cars.

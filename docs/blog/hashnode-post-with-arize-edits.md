AI agents are running around doing stuff. We thought they could use a babysitter.

So we built **Cassandra**, an AI watchdog that monitors other agents, catches mistakes, and tests whether a proposed fix actually works. The project went on to win first place worldwide at a Google Hackathon, along with a $5,000 prize.

**First, who "we" are:**

![Kshitij and Sirjan](https://cdn.hashnode.com/uploads/covers/6a73a662cb21595c283f012d/380ae52d-60c9-4f19-8565-ccff47339402.jpg align="center")

We're both students at **LNMIIT**, Jaipur, India. I'm Kshitij, in my third year, and Sirjan, my senior, is in his fourth. We're the kind of people who can't leave an interesting idea alone: we build it, push it until it breaks, figure out why it broke, and more often than not, that's how a real project takes shape.

**Cassandra** was born on a 2am call where Sirjan and I were supposed to be deciding what to build and were mostly just talking to an LLM about it.

Somewhere along the way, the model started doing the thing: contradicting what it had told us 20 minutes earlier, confidently "reminding" us of decisions we'd never made, quietly forgetting its own context, and sailing on in the same self-assured tone.

We only caught it because we remembered the *ground truth*. And that was the spark: what if you're not in the room to catch it? Not two sleep-deprived people on a call, but a production agent talking to a real customer, confidently wrong, with nobody holding the truth. The model we were brainstorming with had just handed us the pitch.

## The problem: agents don't exactly crash, they fib (sounds familiar?)

Everyone building or for that matter working with LLM agents has felt this specific flavor of dread. Your agent doesn't throw a stack trace. It doesn't "500." It just … makes something up with total confidence in a perfectly friendly tone, and ships it straight to a customer.

That gap between what the tools actually returned and what the model claimed is where the real problem lies.

That's where Arize Phoenix came in. Phoenix is an open-source AI observability and agent evaluation platform that captures traces of agent workflows. Those traces gave us a way to compare what the agent claimed against the evidence its tools actually returned.

When you look at the traces of an agent run in Phoenix, you can see that the lie isn't always in the final answer. Instead, it's in the gap between what actually happened and what the model says happened.

## The idea: an agent whose only job is to watch other agents

Catching these failures often requires someone to inspect conversations, review traces, and write test cases by hand. It's slow, it's tedious, and honestly? A lot of mistakes never get caught at all.

So we built **Cassandra**, an AI whose entire job is to keep an eye on other AIs. Cassandra never pokes around inside the bot it's watching. It just reads the bot's "activity logs" from the outside, like a security guard watching the camera feeds instead of following you around the store.

## How it works: one failure in, one verified fix out

**Cassandra runs a simple loop:** one screw-up in, one proven fix out. It spots a fresh mistake in the traces, figures out what kind occurred and why, and then turns that one failure into a whole batch of tricky test questions. From there, it rewrites the bot's instructions and replays the exact failures to confirm the proposed fix actually works.

![Cassandra's evaluation loop](https://cdn.hashnode.com/uploads/covers/6a73a662cb21595c283f012d/c17c9a6c-2261-493e-b2b6-251cfb1a3b52.png align="center")

*Cassandra's evaluation loop identifies agent failures, generates tests, proposes fixes, and replays failures to evaluate whether the changes work.*

## The twist: our own LLM-as-a-Judge was lying to us

Okay, here's a part we are proud of because it's where the whole project grew up.

At first, our "diagnose" step worked the way most people's do: we used one AI to check another as an LLM judge.

Ask a model "hey, did this other bot mess up?" and trust whatever it tells you. And it worked beautifully, but maybe a little too nicely?

Then, right in the middle of patting ourselves on the back, Sirjan and I hit the same question at once: "But… how do we actually know the judge is right?"

We didn't have a good answer. So we went digging through our own logs and found something kind of mortifying.

When we'd tested our judge, we'd been showing it what the bot's tools actually returned. But in the real, running version, a bug meant it *never* saw any of that.

Our judge had been calling the bot a liar without ever checking the facts.

Which, when it sank in, was pretty humbling. Our judge sounded confident and was quietly, totally unreliable. And this was the exact thing we built Cassandra to catch. We'd built a watchdog, and it had caught the disease it was supposed to cure. Oof.

But that gut-punch is what made the project actually good. It forced a simpler, better idea: when a bot uses tools, those tools already provide evidence of what actually happened.

So instead of asking an AI "does this smell like a lie?", we wrote a dead-simple checker that compares what the bot said to what its tools actually returned.

For every claim we can verify against a tool result, there's one question: is there evidence backing this up?

![How Cassandra checks claims against tool results](https://cdn.hashnode.com/uploads/covers/6a73a662cb21595c283f012d/8147cccd-8f4e-4f54-92f8-aa9ee4cc9303.png align="center")

*Cassandra uses traces collected by Phoenix to inspect agent behavior and compare claims against tool results without modifying the agent being monitored.*

And that was the whole shift: the final "did it mess up or not?" call stopped being an AI's gut feeling.

## The 2am part: the deadline scramble

No honest hackathon story skips the last-night chaos. On deadline day, we re-read the rules properly and realized our hosted demo was running on the wrong model provider. The hackathon required us to use Gemini.

That's not ideal to discover with only hours on the clock.

So we did the responsible, slightly terrifying thing and migrated the whole hosted setup over to Gemini on Vertex AI in one sitting.

That, of course, woke up all the little gremlins, a client-lifecycle bug here, some quota limits there, and an eval that kept timing out.

So we split up and ping-ponged fixes: I buried myself in the traces and the pitch, while Sirjan dug into the code and handled the deploy, with both of us keeping the rest of the pipeline moving the whole time. The Phoenix traces lit up stage by stage, exactly as they had before, so we could actually see the whole thing still worked end to end.

## How Cassandra uses Arize Phoenix for agent observability

Everything Cassandra knows about the agents it monitors comes from the traces Arize Phoenix collects. Those traces let Cassandra inspect what happened during an agent's execution, including the tool calls and responses that help explain a failure.

From there it kind of snowballed. Once Cassandra figures out what went wrong, it writes its verdict straight onto the trace in Phoenix, so the diagnosis lives right on the conversation that caused it. The batches of test questions it proposes get saved there too, which means over time you end up with a growing library of tests based entirely on your own agent's real mistakes and failures.

And it all runs through Phoenix's MCP server, which made the whole thing feel like plugging into a real platform instead of scraping data out of one.

## The recursive bit we can't resist mentioning

Cassandra traces its own reasoning into a second Phoenix project.

The watcher, watching itself, in Phoenix.

That was the moment the project clicked for both of us. The supervisor is just as observable as the agents it supervises because it's using the same telemetry stack and tracing infrastructure to record its own behavior and keep itself honest.

## What's next for Cassandra?

Cassandra was a hackathon project, but building it changed how we think about agent reliability and a shocking amount of that came from just reading our own traces.

Thanks to the Arize team for providing the observability layer that a project like this literally couldn't exist without.

And there's a lot more coming. For v2, we're planning a proper command-line tool, deeper GitHub integration, and better ways to catch the quiet, expensive failures that keep companies up at night.

Cassandra's story is far from over. The project was named for the prophet doomed to see every disaster coming. The difference is, this time, someone's finally listening.

[Check out Cassandra on Devpost >](https://devpost.com/software/cassandra-jilmgy)

Have thoughts, questions, or want to collaborate?

**Reach us:**  
[sirjan.singh036@gmail.com](mailto:sirjan.singh036@gmail.com) | [vermakshitij747@gmail.com](mailto:vermakshitij747@gmail.com)  
LinkedIn: [Sirjan](https://www.linkedin.com/in/sirjan-singh-573534286) | [Kshitij](https://www.linkedin.com/in/kshitij-verma-468b32276/)

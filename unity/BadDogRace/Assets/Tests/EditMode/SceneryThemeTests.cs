using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;
using Object = UnityEngine.Object;

/// What a theme can count on from RouteScenery, for the things it moves each frame.
public class SceneryThemeTests
{
    class Watching : SceneryTheme
    {
        public readonly List<(float meters, bool reducedMotion)> steps = new();
        public override bool Knows(string type) => false;
        public override void Dress(RouteScenery scenery, float spacing) { }
        public override void Step(RouteScenery scenery, float meters, bool reducedMotion) => steps.Add((meters, reducedMotion));
    }

    [Test]
    public void AThemeIsSteppedEveryFrameButNeverWithABrokenPosition()
    {
        string Text(string name) => Resources.Load<TextAsset>($"Tracks/route-sizzle/{name}").text;
        var theme = new Watching();
        var parent = new GameObject("World");
        try
        {
            var scenery = RouteScenery.Build(new RaceTrack(Text("racing-line"), "route-sizzle"), Text("scenery"), Text("layout"), parent.transform, 4f, theme);
            foreach (var meters in new[] { 100f, float.NaN, 100f, float.PositiveInfinity, float.NegativeInfinity }) scenery.Step(meters, false);
            scenery.Step(200f, true);
            Assert.That(theme.steps, Is.EqualTo(new[] { (100f, false), (100f, false), (200f, true) }));
        }
        finally { Object.DestroyImmediate(parent); }
    }
}

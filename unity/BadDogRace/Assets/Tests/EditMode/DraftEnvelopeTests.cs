using NUnit.Framework;
using UnityEngine;

/// The strands of a leader's trail that wrap a rider in their Draft.
public class DraftEnvelopeTests
{
    [Test]
    public void Frame_CarriesEachRidersDraft()
    {
        var frame = JsonUtility.FromJson<RaceFrame>("{\"draft\":0.3,\"rivals\":[{\"draft\":0.2}]}");
        Assert.That(frame.draft, Is.EqualTo(0.3f));
        Assert.That(frame.rivals[0].draft, Is.EqualTo(0.2f));
    }
}

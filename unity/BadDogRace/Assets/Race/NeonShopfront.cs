using System;
using System.Collections.Generic;
using UnityEngine;

/// Shop fronts painted from the concept art (`assets/source/neon-shops`), stood beside the road and turned to face
/// the rider coming up it. One instance collects the pictures of a stretch of road into a mesh that shares the sheet.
public sealed class NeonShopfront
{
    public const float Wide = 22.8f;
    /// Degrees each picture is turned from facing straight across the road.
    const float Turn = 32f;

    [Serializable] public class Shop { public int x, y, w, h, neon; }
    [Serializable] class Listing { public int width, height; public Shop[] shops; public Shop vendingMachine, deliveryCrates; }

    readonly Listing listing;
    readonly List<Vector3> corners = new();
    readonly List<Vector2> uvs = new();
    readonly List<int> triangles = new();

    public NeonShopfront() => listing = JsonUtility.FromJson<Listing>(Resources.Load<TextAsset>("Shops/shops-list").text);

    public static Material Paint()
    {
        var paint = new Material(Resources.Load<Shader>("Race/ShopFront"));
        paint.SetTexture("_BaseMap", Resources.Load<Texture2D>("Shops/shops"));
        return paint;
    }

    public Shop Pick(int index) => listing.shops[index % listing.shops.Length];

    public Shop VendingMachine => listing.vendingMachine;
    public Shop DeliveryCrates => listing.deliveryCrates;

    /// The line a picture stands on, seen from above, left to right for someone facing it, and the way it faces.
    /// `road` is the road's upright pose at the shop and `side` is -1 left of it, 1 right.
    public static (Vector3 left, Vector3 right, Vector3 facing) Ground(Pose road, float side, float halfRoad)
    {
        // Turned so the far end comes in toward the road.
        var facing = road.rotation * Quaternion.Euler(0f, -side * Turn, 0f) * new Vector3(-side, 0f, 0f);
        var centre = RaceTrack.Offset(road, side * (halfRoad + 1.3f + Wide / 2f * Mathf.Sin(Turn * Mathf.Deg2Rad))).position;
        var right = Vector3.Cross(Vector3.up, -facing).normalized * Wide / 2f;
        return (centre - right, centre + right, facing);
    }

    /// Adds one picture standing on the line from `left` to `right`. The ends may be at different heights, on a slope.
    public void Add(Shop shop, Vector3 left, Vector3 right)
    {
        var width = Vector3.ProjectOnPlane(right - left, Vector3.up).magnitude;
        var up = Vector3.up * (width * shop.h / shop.w);
        var n = corners.Count;
        corners.AddRange(new[] { left, left + up, right + up, right });
        float u0 = shop.x / (float)listing.width, u1 = (shop.x + shop.w) / (float)listing.width;
        float v1 = 1f - shop.y / (float)listing.height, v0 = 1f - (shop.y + shop.h) / (float)listing.height;
        uvs.AddRange(new[] { new Vector2(u0, v0), new Vector2(u0, v1), new Vector2(u1, v1), new Vector2(u1, v0) });
        triangles.AddRange(new[] { n, n + 1, n + 2, n, n + 2, n + 3 });
    }

    /// The pictures added so far as one object, or null when there are none.
    public GameObject Build(string name, Transform parent, Material paint)
    {
        if (corners.Count == 0) return null;
        var mesh = new Mesh { name = name };
        mesh.SetVertices(corners);
        mesh.SetUVs(0, uvs);
        mesh.SetTriangles(triangles, 0);
        var made = new GameObject(name, typeof(MeshFilter), typeof(MeshRenderer));
        made.transform.SetParent(parent, false);
        made.GetComponent<MeshFilter>().sharedMesh = mesh;
        made.GetComponent<MeshRenderer>().sharedMaterial = paint;
        return made;
    }
}

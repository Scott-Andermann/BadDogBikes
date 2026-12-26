// Neon Alley toon look for URP: vertex colors, two-band lighting, colored rim light, fog,
// optional emission for glowing surfaces, and an inverted-hull plum outline.
Shader "Race/Toon"
{
    Properties
    {
        _Tint ("Tint", Color) = (1,1,1,1)
        _TintAmount ("Tint amount", Range(0,1)) = 0
        _Shadow ("Shadow color", Color) = (0.36,0.27,0.52,1)
        _RimColor ("Rim color", Color) = (0.33,0.87,0.94,1)
        _RimPower ("Rim power", Range(0.5,8)) = 3
        _Emission ("Emission", Range(0,8)) = 0
        _FogAmount ("Fog amount", Range(0,1)) = 1
        _OutlineColor ("Outline color", Color) = (0.094,0.059,0.141,1)
        _OutlineWidth ("Outline width", Range(0,0.2)) = 0.03
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" "RenderPipeline"="UniversalPipeline" "Queue"="Geometry" }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
        #include "Packages/com.unity.render-pipelines.core/ShaderLibrary/Color.hlsl"
        CBUFFER_START(UnityPerMaterial)
            half4 _Tint; half _TintAmount; half4 _Shadow; half4 _RimColor; half _RimPower; half _Emission; half _FogAmount;
            half4 _OutlineColor; half _OutlineWidth;
        CBUFFER_END
        ENDHLSL

        Pass
        {
            Name "Toon"
            Tags { "LightMode"="UniversalForward" }
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #pragma multi_compile_local _ RAINFOREST_LIGHT
            #include "RainforestLight.hlsl"
            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; half4 color : COLOR; };
            struct Varyings { float4 positionCS : SV_POSITION; float3 normalWS : TEXCOORD0; float3 positionWS : TEXCOORD1; half4 color : COLOR; half fog : TEXCOORD2; };
            Varyings vert(Attributes i)
            {
                Varyings o;
                VertexPositionInputs p = GetVertexPositionInputs(i.positionOS.xyz);
                o.positionCS = p.positionCS;
                o.positionWS = p.positionWS;
                o.normalWS = TransformObjectToWorldNormal(i.normalOS);
                o.color = i.color;
                o.fog = ComputeFogFactor(p.positionCS.z);
                return o;
            }
            half4 frag(Varyings i) : SV_Target
            {
                // Vertex colors are authored in sRGB; the project renders in linear space.
                half3 base = lerp(SRGBToLinear(i.color.rgb), _Tint.rgb, _TintAmount);
                Light light = GetMainLight();
                float3 n = normalize(i.normalWS);
                half ndl = dot(n, light.direction) * 0.5 + 0.5;
                half band = ndl > 0.55 ? 1.0 : (ndl > 0.3 ? 0.78 : 0.6);
                half3 lit = lerp(base * _Shadow.rgb * 1.6, base, band) * max(light.color, 0.6);
                float3 v = normalize(GetWorldSpaceViewDir(i.positionWS));
                half rim = pow(saturate(1 - dot(n, v)), _RimPower);
                lit += _RimColor.rgb * step(0.45, rim) * 0.5;
                // Glowing surfaces skip shading and push a little past 1 so bloom picks them up.
                lit = lerp(lit, base * (1 + _Emission * 0.25), saturate(_Emission));
                #if defined(RAINFOREST_LIGHT)
                    lit = RainforestLight(lit, i.positionWS);
                #else
                    lit = lerp(lit, MixFog(lit, i.fog), _FogAmount);
                #endif
                return half4(lit, 1);
            }
            ENDHLSL
        }

        Pass
        {
            Name "Outline"
            Tags { "LightMode"="SRPDefaultUnlit" }
            Cull Front
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #pragma multi_compile_local _ RAINFOREST_LIGHT
            #include "RainforestLight.hlsl"
            struct Attributes { float4 positionOS : POSITION; float3 normalOS : NORMAL; };
            struct Varyings { float4 positionCS : SV_POSITION; half fog : TEXCOORD0; };
            Varyings vert(Attributes i)
            {
                Varyings o;
                float3 pos = i.positionOS.xyz + normalize(i.normalOS) * _OutlineWidth;
                o.positionCS = TransformObjectToHClip(pos);
                o.fog = ComputeFogFactor(o.positionCS.z);
                return o;
            }
            half4 frag(Varyings i) : SV_Target { return half4(MixFog(_OutlineColor.rgb, i.fog), 1); }
            ENDHLSL
        }
    }
}

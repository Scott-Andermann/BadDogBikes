Shader "Race/Rainforest"
{
    Properties
    {
        _BaseMap ("Sheet", 2D) = "white" {}
        _Core ("Interior", Color) = (0,0,0,0)
        _Tint ("Tint", Color) = (1,1,1,1)
        _Dapple ("Sun through leaves", Float) = 1
    }
    SubShader
    {
        Tags { "RenderType"="TransparentCutout" "RenderPipeline"="UniversalPipeline" "Queue"="AlphaTest" }
        Pass
        {
            Tags { "LightMode"="UniversalForward" }
            Cull Off
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "RainforestLight.hlsl"
            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);
            CBUFFER_START(UnityPerMaterial)
                half4 _Core;
                half4 _Tint;
                half _Dapple;
            CBUFFER_END

            struct Attributes { float4 position : POSITION; float2 uv : TEXCOORD0; half4 shade : COLOR; };
            struct Varyings { float4 position : SV_POSITION; float2 uv : TEXCOORD0; float3 world : TEXCOORD1; half shade : TEXCOORD2; };

            Varyings vert(Attributes v)
            {
                Varyings o;
                o.position = TransformObjectToHClip(v.position.xyz);
                o.world = TransformObjectToWorld(v.position.xyz);
                o.uv = v.uv;
                o.shade = v.shade.r;
                return o;
            }

            half4 frag(Varyings i) : SV_Target
            {
                half4 paint = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, i.uv);
                clip(max(paint.a, _Core.a) - 0.45);
                half3 color = lerp(_Core.rgb, paint.rgb, paint.a) * i.shade;
                color *= _Tint.rgb;
                return half4(_Dapple > 0.5 ? RainforestLight(color, i.world) : RainforestHaze(color, i.world), 1);
            }
            ENDHLSL
        }
    }
}

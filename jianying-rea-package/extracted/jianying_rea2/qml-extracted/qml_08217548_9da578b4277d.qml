mimport QtQuick
import GeneralBiz
import VECreator
import GeneralBizUI

Item {
    id:root
    Accessible.name: {
        return VEQmlHelper.GetAutomationIDName(this)
    }
    Text {
        Accessible.description: parent.Accessible.name
    }

    property bool enabled: true
    
    //颜色设置
    property color background_color: Qt.rgba(224, 224, 224, 1)
    property color inner_color: "#343337"
    property color ring_color: Qt.rgba(0, 255, 0, 1)
    property color slider_color: Qt.rgba(255, 0, 0, 1.0)

    //size设置
    property var diameter : 100
    property alias ring_width: dial_canvas.ring_width

    //角度信息
    property var angle: 0
    onAngleChanged: {
        dial_canvas.updateSweep()
    }

    //支持外部设置角度
    function setRotation(r) {
        if (r !== root.angle) {
            root.angle = r
            dial_canvas.updateSweep()
        }
    }

    function getDisableColor(originColor) {
        return Qt.rgba(originColor.r, originColor.g, originColor.b, originColor.a * 0.20)
    }

    onEnabledChanged: {
        dial_canvas.updateSweep()
    }

    Canvas {
        id: dial_canvas
        width: parent.width
        height: parent.height

        property point center_point
        property var radius
        property var radian_sweep
        property var radian_size: Math.PI * 10 / 180
        property var ring_width: 10
        property var bk_color: root.enabled ? root.background_color : getDisableColor(root.background_color)
        property var ring_color: root.enabled ? root.ring_color :getDisableColor(root.ring_color)
        property var slider_color: root.enabled ? root.slider_color : getDisableColor(root.slider_color)
        property var inner_color: root.enabled ? root.inner_color : getDisableColor(root.inner_color)
    
        Component.onCompleted: {
            center_point.x = width / 2
            center_point.y = height / 2
            radius = root.diameter / 2 - ring_width - 1
            radian_sweep = 0
            radian_sweep = root.angle * Math.PI / 180
        }

        function drawBkCircle(ctx) {
            ctx.strokeStyle = ring_color
            ctx.fillStyle = inner_color
            ctx.lineWidth = ring_width
            ctx.beginPath()
            ctx.arc(center_point.x, center_point.y, radius, 0, 2*Math.PI, true)
            ctx.fill()
            ctx.stroke()
        }

        function drawProgressArc(ctx) {
            ctx.strokeStyle = slider_color
            ctx.lineWidth = ring_width
            ctx.beginPath()
            ctx.arc(center_point.x, center_point.y, radius, radian_sweep - (Math.PI / 2), 3 * Math.PI / 2 , true)
            ctx.stroke()
        }

        onPaint: {
            var ctx = getContext("2d")

            ctx.save()

            //填充背景
            ctx.fillStyle = bk_color
            ctx.fillRect(0,0,width,height)

            //背景环
            drawBkCircle(ctx)

            //进度环
            drawProgressArc(ctx)

            ctx.restore()
        }

        function updateSweep() {
            radian_sweep = root.angle * Math.PI / 180

            var ctx = getContext("2d")
            if (ctx === null) {
                return
            }
            
            ctx.reset()
            requestPaint()
        }
    }
}

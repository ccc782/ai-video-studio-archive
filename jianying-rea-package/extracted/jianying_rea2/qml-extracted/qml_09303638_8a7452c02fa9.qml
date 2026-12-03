rimport QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import QtQuick.Shapes
import Qt.labs.platform
import Qt5Compat.GraphicalEffects
import GeneralBiz
import FusionUI

import VECreator
Canvas {
    id: canvas
    antialiasing: true
    property color primaryColor: LVColor.White0A
    property color secondaryColor: LVColor.Brand_Primary_Default

    property int centerWidth: width / 2
    property int centerHeight: height / 2
    property int radius: width / 2 - 1
    property int lineWidth: 1

    property int minimumValue: 0
    property int maximumValue: 100
    property int currentValue: 0
    property real angle: (currentValue - minimumValue) / (maximumValue - minimumValue) * 2 * Math.PI
    property real angleOffset: -Math.PI / 2

    onCurrentValueChanged: requestPaint()
    onPaint: {
        var ctx = getContext("2d");
        ctx.save();

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.beginPath();
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = primaryColor
        ctx.arc(canvas.centerWidth,
                canvas.centerHeight,
                canvas.radius,
                angleOffset + canvas.angle,
                angleOffset + 2*Math.PI);
        ctx.stroke();

        ctx.beginPath();
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = canvas.secondaryColor;
        ctx.arc(canvas.centerWidth,
                canvas.centerHeight,
                canvas.radius,
                canvas.angleOffset,
                canvas.angleOffset + canvas.angle);
        ctx.stroke();

        ctx.restore();
    }
}

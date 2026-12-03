Wimport QtQuick
import GeneralBiz
import FusionUI
import Material

import VECreator

QUIShapeRectangle {
    id: root
    width: 184
    height: 27
    color: LVColor.Clear
    property VETabEffectGridModel viewModel: null
    property int titleLeftMargin: 20

    Text {
        id: title
        text: viewModel ? viewModel.title : ""
        color: LVColor.Grey1
        font: LVFont.OverlineRegular10
        width: 168
        height: 18
        anchors {
            top: root.top
            topMargin: 8
            left: root.left
            leftMargin: titleLeftMargin
        }
        verticalAlignment: Text.AlignVCenter
    }

    Rectangle {
        id: detail
        color: LVColor.Alpha10W
        height: 1
        anchors {
            left: root.left
            right: root.right
            bottom: root.bottom
        }
    }

    MouseArea{
        anchors.fill: parent
        hoverEnabled: true

        onEntered: {
            if(viewModel)
            {
                viewModel.titleEnter()
            }
        }
    }

}

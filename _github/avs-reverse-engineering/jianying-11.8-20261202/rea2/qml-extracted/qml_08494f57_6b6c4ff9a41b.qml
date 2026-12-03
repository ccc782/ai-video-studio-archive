Himport QtQuick

Rectangle {
    id: root
    clip: true
    color: "#014A51"
    z: 100

    property color lineColor: "#064e54"

    Item {
        id: animaItem
        height: row.height
        width: row.width

        Row {
            id: row
            readonly property int extraModel: 2
            readonly property real itemWidth: 17

            spacing: 10

            Repeater {
                model: Math.round(root.width) / (row.spacing + row.itemWidth) + row.extraModel

                Rectangle {
                    color: root.lineColor
                    height: root.height
                    width: row.itemWidth

                    transform: Matrix4x4 {
                        matrix: Qt.matrix4x4(1, -0.5, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
                    }
                }
            }
        }

        PropertyAnimation on x  {
            duration: 3000
            from: -((row.spacing + row.itemWidth) * row.extraModel)
            loops: Animation.Infinite
            to: 0
        }
    }
}

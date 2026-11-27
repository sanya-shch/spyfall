import React from "react";

import { ReactComponent as SpySvg } from "../../assets/user-secret-solid.svg";
import { ReactComponent as UserSvg } from "../../assets/user-solid.svg";
import { ReactComponent as AstronautSvg } from "../../assets/user-astronaut-solid.svg";
import { ReactComponent as DoctorSvg } from "../../assets/user-doctor-solid.svg";
import { ReactComponent as GraduateSvg } from "../../assets/user-graduate-solid.svg";
import { ReactComponent as NinjaSvg } from "../../assets/user-ninja-solid.svg";
import { ReactComponent as UserTieSvg } from "../../assets/user-tie-solid.svg";

import "./style.css";

function getRandomInt(min, max) {
  min = Math.ceil(min);
  max = Math.floor(max);
  return Math.floor(Math.random() * (max - min)) + min; //Максимум не включается, минимум включается
}

const HomeBG = () => {
  const newBD = React.useMemo(
    () =>
      Array(22)
        .fill(0)
        .map((item, index) => (
          <div className="row" key={`row_item_${index.toString()}`}>
            <div>
              {Array(20)
                .fill(0)
                .map((insideItem, insideIndex) => {
                  const randomNumber = getRandomInt(1, 10);
                  let Component = UserSvg;

                  if (randomNumber === 1) {
                    Component = SpySvg;
                  } else if (randomNumber === 2) {
                    Component = SpySvg;
                  } else if (randomNumber === 3) {
                    Component = AstronautSvg;
                  } else if (randomNumber === 4) {
                    Component = DoctorSvg;
                  } else if (randomNumber === 5) {
                    Component = GraduateSvg;
                  } else if (randomNumber === 6) {
                    Component = NinjaSvg;
                  } else if (randomNumber === 7) {
                    Component = UserTieSvg;
                  } else if (randomNumber === 8) {
                    Component = UserSvg;
                  } else if (randomNumber === 9) {
                    Component = UserSvg;
                  }

                  return (
                    <React.Fragment
                      key={`row_item_one_${insideIndex.toString()}`}
                    >
                      <Component
                        style={
                          randomNumber === 1 ? { "--svgclr": "#ca3e47" } : {}
                        }
                      />
                    </React.Fragment>
                  );
                })}
            </div>
            <div>
              {Array(20)
                .fill(0)
                .map((insideItem, insideIndex) => {
                  const randomNumber = getRandomInt(1, 10);
                  let Component = UserSvg;

                  if (randomNumber === 1) {
                    Component = SpySvg;
                  } else if (randomNumber === 2) {
                    Component = SpySvg;
                  } else if (randomNumber === 3) {
                    Component = AstronautSvg;
                  } else if (randomNumber === 4) {
                    Component = DoctorSvg;
                  } else if (randomNumber === 5) {
                    Component = GraduateSvg;
                  } else if (randomNumber === 6) {
                    Component = NinjaSvg;
                  } else if (randomNumber === 7) {
                    Component = UserTieSvg;
                  } else if (randomNumber === 8) {
                    Component = UserSvg;
                  } else if (randomNumber === 9) {
                    Component = UserSvg;
                  }

                  return (
                    <React.Fragment
                      key={`row_item_one_${insideIndex.toString()}`}
                    >
                      <Component
                        style={
                          randomNumber === 1 ? { "--svgclr": "#ca3e47" } : {}
                        }
                      />
                    </React.Fragment>
                  );
                })}
            </div>
          </div>
        )),
    []
  );

  return <>{newBD}</>;
};

export default HomeBG;

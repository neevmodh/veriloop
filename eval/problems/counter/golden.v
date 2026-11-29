module counter (
    input  wire       clk,
    input  wire       rst,
    input  wire       en,
    input  wire       up,
    output reg  [3:0] count,
    output wire       wrap
);
    assign wrap = en && ((up && count == 4'd15) || (!up && count == 4'd0));
    always @(posedge clk) begin
        if (rst)
            count <= 4'd0;
        else if (en) begin
            if (up) count <= count + 4'd1;
            else    count <= count - 4'd1;
        end
    end
endmodule
